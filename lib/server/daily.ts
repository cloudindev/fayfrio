import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate, todayInMadrid } from "@/lib/dates";
import { DomainError, ForbiddenError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { monthOf } from "@/lib/kpi-engine/calendar";
import {
  type DayInput,
  MANUAL_KPI_KEYS,
  type ManualKpiKey,
  type ManualKpiValue,
} from "@/lib/kpi-engine/types";
import { type Actor, audit, diffEntries } from "@/lib/server/audit";
import { assertMonthOpen, isMonthClosed } from "@/lib/server/periods";
import { getFeatureFlags } from "@/lib/server/settings";
import {
  AUTO_FIELD_LABELS,
  AUTO_FIELDS,
  type AutoField,
  type DailyReportInput,
  dailyReportSchema,
} from "@/lib/validation/daily";

export const dailyInclude = {
  truck: true,
  manualEntries: true,
} satisfies Prisma.DailyRecordInclude;

export type DailyRecordFull = Prisma.DailyRecordGetPayload<{ include: typeof dailyInclude }>;

/** Registro de BD → entrada del motor de cálculo. */
export function recordToDayInput(record: DailyRecordFull): DayInput {
  const manual: Partial<Record<ManualKpiKey, ManualKpiValue>> = {};
  for (const entry of record.manualEntries) {
    manual[entry.kpi] = { status: entry.status, incidents: entry.incidents };
  }
  return {
    date: dbDateToIso(record.date),
    worked: record.worked,
    truckPallets: record.truck?.pallets ?? null,
    deliveries: record.deliveries,
    pendingDeliveries: record.pendingDeliveries,
    justifiedPendingDeliveries: record.justifiedPendingDeliveries,
    transitType: record.transitType,
    zone: record.zone,
    loadingMinutes: record.loadingMinutes,
    platformExcessMinutes: record.platformExcessMinutes,
    unloadingMinutes: record.unloadingMinutes,
    plannedEndMinutes: record.plannedEndMinutes,
    actualEndMinutes: record.actualEndMinutes,
    overtimeMinutes: record.overtimeMinutes,
    manual,
  };
}

/** Estado del parte tras guardarlo. */
export function computeStatus(record: {
  worked: boolean;
  syncedAt: Date | null;
  manualCount: number;
}): "PENDING" | "AUTO_FILLED" | "REVIEWED" {
  if (!record.worked || record.manualCount >= MANUAL_KPI_KEYS.length) return "REVIEWED";
  return record.syncedAt ? "AUTO_FILLED" : "PENDING";
}

/**
 * Autoevaluación del chofer: puede editar su parte mientras nadie de la oficina lo haya guardado.
 * Cuando lo guarda el jefe de tráfico o un administrador, queda revisado y el chofer ya no lo toca.
 */
export function editableByDriver(
  record: { reviewedAt: Date | null; reviewedById: string | null } | null,
  driverUserId: string,
): boolean {
  return !record || record.reviewedAt === null || record.reviewedById === driverUserId;
}

/** true si el último en guardar el parte fue el propio chofer (pendiente de revisar). */
export function isSelfReported(
  record: { reviewedById: string | null } | null,
  driverUserId: string | null | undefined,
): boolean {
  return !!record?.reviewedById && !!driverUserId && record.reviewedById === driverUserId;
}

export async function getDailyReport(driverId: string, date: string) {
  const [driver, record, trucks, closed] = await Promise.all([
    db().driver.findUnique({
      where: { id: driverId },
      include: { defaultTruck: true, user: { select: { id: true } } },
    }),
    db().dailyRecord.findUnique({
      where: { driverId_date: { driverId, date: isoToDbDate(date) } },
      include: dailyInclude,
    }),
    db().truck.findMany({ where: { active: true }, orderBy: { plate: "asc" } }),
    isMonthClosed(monthOf(date)),
  ]);
  return { driver, record, trucks, closed };
}

/**
 * Guarda el parte diario del jefe de tráfico.
 * - Mes cerrado → error.
 * - Corregir un dato que vino de la sincronización exige motivo, y lo marca como corregido a
 *   mano (la sincronización ya no lo pisa).
 * - Todo cambio queda en la auditoría.
 */
export async function saveDailyReport(
  actor: Actor,
  raw: unknown,
  options: { asDriver?: boolean } = {},
): Promise<DailyRecordFull> {
  const input: DailyReportInput = dailyReportSchema.parse(raw);
  const date = isoToDbDate(input.date);

  return db().$transaction(async (tx) => {
    await assertMonthOpen(monthOf(input.date), tx);

    const driver = await tx.driver.findUnique({ where: { id: input.driverId } });
    if (!driver) throw new DomainError("El chofer no existe.");
    if (input.truckId) {
      const truck = await tx.truck.findUnique({ where: { id: input.truckId } });
      if (!truck) throw new DomainError("El camión no existe.");
    }

    const existing = await tx.dailyRecord.findUnique({
      where: { driverId_date: { driverId: input.driverId, date } },
      include: dailyInclude,
    });
    // Dentro de la transacción: si la oficina lo acaba de revisar, el chofer ya no lo pisa.
    if (options.asDriver && !editableByDriver(existing, actor.id)) {
      throw new DomainError(
        "El jefe de tráfico ya ha revisado este parte: ya no puedes modificarlo.",
      );
    }

    const values: Record<AutoField, unknown> = Object.fromEntries(
      AUTO_FIELDS.map((f) => [f, input[f]]),
    ) as Record<AutoField, unknown>;

    // Datos automáticos corregidos a mano.
    const changedAuto = existing
      ? AUTO_FIELDS.filter((f) => JSON.stringify(existing[f]) !== JSON.stringify(values[f]))
      : [];
    if (existing?.syncedAt && changedAuto.length > 0 && !input.reason) {
      throw new DomainError(
        `Indica el motivo de la corrección de: ${changedAuto.map((f) => AUTO_FIELD_LABELS[f]).join(", ")}.`,
      );
    }
    const overridden = new Set(existing?.manuallyOverridden ?? []);
    if (existing?.syncedAt) changedAuto.forEach((f) => overridden.add(f));

    const data = {
      ...values,
      notes: input.notes,
      manuallyOverridden: [...overridden],
      reviewedById: actor.id,
      reviewedAt: new Date(),
    } as Prisma.DailyRecordUncheckedUpdateInput;

    const record = existing
      ? await tx.dailyRecord.update({ where: { id: existing.id }, data })
      : await tx.dailyRecord.create({
          data: {
            ...(data as Prisma.DailyRecordUncheckedCreateInput),
            driverId: input.driverId,
            date,
          },
        });

    const entityBase = { action: "daily.update", entity: "DailyRecord", entityId: record.id };
    const entries = diffEntries(
      { ...entityBase, reason: input.reason },
      existing as unknown as Record<string, unknown> | null,
      { ...values, notes: input.notes },
      [...AUTO_FIELDS, "notes"],
    );
    if (!existing)
      entries.unshift({
        action: "daily.create",
        entity: "DailyRecord",
        entityId: record.id,
        after: { driverId: input.driverId, date: input.date },
      });

    // KPIs manuales: upsert de los valorados, borrado de los que vuelven a "pendiente".
    const previous = new Map((existing?.manualEntries ?? []).map((e) => [e.kpi, e]));
    const sent = new Set(input.manual.map((m) => m.kpi));
    for (const m of input.manual) {
      const prev = previous.get(m.kpi);
      const next = {
        status: m.status,
        incidents: m.status === "OK" ? 0 : m.incidents,
        note: m.note,
        photoKey: m.photoKey,
      };
      const before = prev
        ? {
            status: prev.status,
            incidents: prev.incidents,
            note: prev.note,
            photoKey: prev.photoKey,
          }
        : null;
      if (JSON.stringify(before) === JSON.stringify(next)) continue;
      await tx.manualKpiEntry.upsert({
        where: { dailyRecordId_kpi: { dailyRecordId: record.id, kpi: m.kpi } },
        create: { dailyRecordId: record.id, kpi: m.kpi, ...next, updatedById: actor.id },
        update: { ...next, updatedById: actor.id },
      });
      entries.push({
        action: "manualKpi.update",
        entity: "DailyRecord",
        entityId: record.id,
        field: m.kpi,
        before,
        after: next,
      });
    }
    for (const [kpi, prev] of previous) {
      if (sent.has(kpi)) continue;
      await tx.manualKpiEntry.delete({ where: { id: prev.id } });
      entries.push({
        action: "manualKpi.delete",
        entity: "DailyRecord",
        entityId: record.id,
        field: kpi,
        before: { status: prev.status, incidents: prev.incidents },
        after: null,
      });
    }

    const status = computeStatus({
      worked: input.worked,
      syncedAt: record.syncedAt,
      manualCount: input.manual.length,
    });
    const saved = await tx.dailyRecord.update({
      where: { id: record.id },
      data: { status },
      include: dailyInclude,
    });
    await audit(tx, actor, entries);
    return saved;
  });
}

/**
 * Parte rellenado por el propio chofer (autoevaluación).
 * - Requiere la vista «Mi mes» y la autoevaluación activadas en Opciones.
 * - El chofer sale SIEMPRE de la sesión (se ignora el que venga en el formulario).
 * - Solo hasta el día de hoy, en meses abiertos y mientras la oficina no lo haya revisado.
 */
export async function saveOwnDailyReport(
  actor: Actor,
  driverId: string,
  raw: unknown,
): Promise<DailyRecordFull> {
  const flags = await getFeatureFlags();
  if (!flags.driverPortalEnabled || !flags.driverSelfReportEnabled) {
    throw new ForbiddenError("FayFrio no ha activado que los choferes rellenen su parte.");
  }
  const input = dailyReportSchema.parse(raw);
  if (input.date > todayInMadrid()) {
    throw new DomainError("No puedes rellenar el parte de un día que aún no ha llegado.");
  }
  return saveDailyReport(actor, { ...input, driverId }, { asDriver: true });
}
