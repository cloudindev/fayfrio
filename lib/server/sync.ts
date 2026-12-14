import "server-only";
import { db } from "@/lib/db";
import { isoToDbDate } from "@/lib/dates";
import type { Prisma } from "@/lib/generated/prisma/client";
import { monthOf } from "@/lib/kpi-engine/calendar";
import { overtimeMinutes } from "@/lib/integrations/sesame";
import type { OptimoDriverDay, SesameEmployeeDay } from "@/lib/integrations/types";
import { type Actor, SYSTEM_ACTOR, audit } from "@/lib/server/audit";
import {
  getOptimoRouteClient,
  getSesameClient,
  PROVIDER_LABELS,
  type Provider,
} from "@/lib/server/integrations";
import { isMonthClosed } from "@/lib/server/periods";
import { getFeatureFlags } from "@/lib/server/settings";
import type { AutoField } from "@/lib/validation/daily";

type Trigger = "CRON" | "MANUAL";
type SyncStatus = "SUCCESS" | "PARTIAL" | "ERROR" | "SKIPPED";

export interface SyncResult {
  source: Provider;
  status: SyncStatus;
  recordsAffected: number;
  warnings: string[];
  error: string | null;
}

type Patch = Partial<Record<AutoField, unknown>>;

/**
 * Aplica datos automáticos a un parte respetando las correcciones manuales:
 * los campos en `manuallyOverridden` no se tocan. Crea el parte si no existe.
 * Devuelve true si ha cambiado algo.
 */
async function applyPatch(
  tx: Prisma.TransactionClient,
  driver: { id: string; defaultZone: string | null; defaultTransit: string | null },
  date: string,
  patch: Patch,
): Promise<boolean> {
  const where = { driverId_date: { driverId: driver.id, date: isoToDbDate(date) } };
  const existing = await tx.dailyRecord.findUnique({ where });
  if (existing?.status === "LOCKED") return false;
  const overridden = new Set(existing?.manuallyOverridden ?? []);
  const data: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(patch)) {
    if (overridden.has(field)) continue;
    if (existing && (existing as Record<string, unknown>)[field] === value) continue;
    data[field] = value;
  }
  const now = new Date();
  if (!existing) {
    await tx.dailyRecord.create({
      data: {
        driverId: driver.id,
        date: isoToDbDate(date),
        // Zona y tránsito no vienen de OptimoRoute: valores por defecto del chofer.
        zone: (driver.defaultZone as never) ?? null,
        transitType: (driver.defaultTransit as never) ?? null,
        ...(data as object),
        status: "AUTO_FILLED",
        syncedAt: now,
      },
    });
    return true;
  }
  await tx.dailyRecord.update({
    where: { id: existing.id },
    data: {
      ...(data as object),
      syncedAt: now,
      ...(existing.status === "PENDING" ? { status: "AUTO_FILLED" } : {}),
    },
  });
  return Object.keys(data).length > 0;
}

async function run(
  source: Provider,
  date: string,
  trigger: Trigger,
  actor: Actor,
  body: () => Promise<{ affected: number; warnings: string[] }>,
): Promise<SyncResult> {
  const record = await db().syncRun.create({
    data: {
      source,
      date: isoToDbDate(date),
      status: "RUNNING",
      trigger,
      triggeredById: actor.id === SYSTEM_ACTOR.id ? null : actor.id,
    },
  });
  let result: SyncResult;
  try {
    if (await isMonthClosed(monthOf(date))) {
      result = {
        source,
        status: "SKIPPED",
        recordsAffected: 0,
        warnings: ["Mes cerrado: no se modifica."],
        error: null,
      };
    } else {
      const { affected, warnings } = await body();
      result = {
        source,
        status: warnings.length ? "PARTIAL" : "SUCCESS",
        recordsAffected: affected,
        warnings,
        error: null,
      };
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error desconocido";
    result = {
      source,
      status: "ERROR",
      recordsAffected: 0,
      warnings: [],
      error: message.slice(0, 1000),
    };
  }
  await db().syncRun.update({
    where: { id: record.id },
    data: {
      status: result.status,
      recordsAffected: result.recordsAffected,
      warnings: result.warnings,
      error: result.error,
      finishedAt: new Date(),
    },
  });
  return result;
}

/** Sincroniza OptimoRoute de un día: entregas, pendientes, camión y horas de fin. */
export async function syncOptimoRoute(
  date: string,
  trigger: Trigger,
  actor: Actor = SYSTEM_ACTOR,
): Promise<SyncResult> {
  return run("OPTIMOROUTE", date, trigger, actor, async () => {
    const client = await getOptimoRouteClient();
    if (!client)
      throw new Error(
        `${PROVIDER_LABELS.OPTIMOROUTE}: falta la clave de API (Configuración → Integraciones).`,
      );
    const { plannedEndServiceMinutes } = await getFeatureFlags();
    const days: OptimoDriverDay[] = await client.getDay(date, {
      serviceMinutes: plannedEndServiceMinutes,
    });
    const [drivers, trucks] = await Promise.all([
      db().driver.findMany({ where: { optimorouteDriverId: { not: null } } }),
      db().truck.findMany(),
    ]);
    const driverBy = new Map(drivers.map((d) => [d.optimorouteDriverId!.toLowerCase(), d]));
    const truckBy = new Map<string, string>();
    for (const t of trucks) {
      truckBy.set(t.plate.toLowerCase(), t.id);
      if (t.optimorouteVehicleId) truckBy.set(t.optimorouteVehicleId.toLowerCase(), t.id);
    }
    const warnings: string[] = [];
    let affected = 0;
    for (const day of days) {
      const driver = driverBy.get(day.driverKey.toLowerCase());
      if (!driver) {
        warnings.push(
          `Chofer de OptimoRoute sin mapear: ${day.driverKey}${day.driverName ? ` (${day.driverName})` : ""}`,
        );
        continue;
      }
      const truckId = day.vehicleKey
        ? (truckBy.get(day.vehicleKey.toLowerCase().replace(/\s+/g, "")) ??
          truckBy.get(day.vehicleKey.toLowerCase()) ??
          null)
        : null;
      if (day.vehicleKey && !truckId)
        warnings.push(`Vehículo de OptimoRoute sin mapear: ${day.vehicleKey} (${driver.name})`);
      const patch: Patch = {
        worked: true,
        deliveries: day.deliveries,
        pendingDeliveries: day.pendingDeliveries,
        plannedEndMinutes: day.plannedEndMinutes,
        actualEndMinutes: day.actualEndMinutes,
        ...(truckId
          ? { truckId }
          : driver.defaultTruckId
            ? { truckId: driver.defaultTruckId }
            : {}),
      };
      const changed = await db().$transaction(async (tx) => {
        const did = await applyPatch(tx, driver, date, patch);
        // Motivos de pendientes (form.note): solo si nadie los ha escrito ya a mano.
        if (day.pendingReasons) {
          await tx.dailyRecord.updateMany({
            where: {
              driverId: driver.id,
              date: isoToDbDate(date),
              pendingReasons: null,
              status: { not: "LOCKED" },
            },
            data: { pendingReasons: day.pendingReasons },
          });
        }
        return did;
      });
      if (changed) affected++;
    }
    return { affected, warnings };
  });
}

/** Sincroniza Sesame de un día: horas extra a partir de horas trabajadas vs previstas. */
export async function syncSesame(
  date: string,
  trigger: Trigger,
  actor: Actor = SYSTEM_ACTOR,
): Promise<SyncResult> {
  return run("SESAME", date, trigger, actor, async () => {
    const client = await getSesameClient();
    if (!client)
      throw new Error(
        `${PROVIDER_LABELS.SESAME}: falta el token de API (Configuración → Integraciones).`,
      );
    const drivers = await db().driver.findMany({
      where: { active: true, sesameEmployeeId: { not: null } },
    });
    if (drivers.length === 0)
      return { affected: 0, warnings: ["Ningún chofer tiene ID de Sesame."] };
    const rows: SesameEmployeeDay[] = await client.getWorkedHours(
      date,
      drivers.map((d) => d.sesameEmployeeId!),
    );
    const byEmployee = new Map(rows.map((r) => [r.employeeId, r]));
    let affected = 0;
    for (const d of drivers) {
      const row = byEmployee.get(d.sesameEmployeeId!);
      if (!row || row.secondsWorked <= 0) continue; // sin fichajes: no se crea parte
      const changed = await db().$transaction((tx) =>
        applyPatch(tx, d, date, { worked: true, overtimeMinutes: overtimeMinutes(row) }),
      );
      if (changed) affected++;
    }
    return { affected, warnings: [] };
  });
}

/** Sincroniza ambos proveedores de un día y deja constancia en la auditoría. */
export async function syncDay(
  date: string,
  trigger: Trigger,
  actor: Actor = SYSTEM_ACTOR,
): Promise<SyncResult[]> {
  const results = [
    await syncOptimoRoute(date, trigger, actor),
    await syncSesame(date, trigger, actor),
  ];
  await audit(db(), actor, [
    {
      action: trigger === "CRON" ? "sync.cron" : "sync.manual",
      entity: "SyncRun",
      entityId: date,
      after: results.map((r) => ({
        source: r.source,
        status: r.status,
        records: r.recordsAffected,
      })),
    },
  ]);
  return results;
}
