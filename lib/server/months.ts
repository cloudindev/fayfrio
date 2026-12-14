import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate, monthRange } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { isMaterialPendingActive } from "@/lib/kpi-engine/adjustments";
import { addMonths } from "@/lib/kpi-engine/calendar";
import { computeMonth } from "@/lib/kpi-engine/month";
import type { AdjustmentInput, MonthBreakdown, YearMonth } from "@/lib/kpi-engine/types";
import { type Actor, audit } from "@/lib/server/audit";
import { dailyInclude, recordToDayInput } from "@/lib/server/daily";
import type { Db } from "@/lib/server/db-types";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { isMonthClosed } from "@/lib/server/periods";

/** Copia congelada que se guarda al cerrar el mes. */
export interface SettlementSnapshot {
  driverName: string;
  configId: string;
  breakdown: MonthBreakdown;
}

export interface DriverMonth {
  driverId: string;
  driverName: string;
  month: YearMonth;
  closed: boolean;
  breakdown: MonthBreakdown;
  /** Ajustes guardados (para poder editarlos), con su id. */
  adjustmentRows: Array<{
    id: string;
    type: AdjustmentInput["type"];
    date: string;
    percent: number | null;
    note: string | null;
    auto: boolean;
    sourceId: string | null;
    settledAt: string | null;
    month: string;
  }>;
}

/** Meses de historial que se miran para detectar reiteraciones (de sobra para la ventana). */
const HISTORY_MONTHS = 24;

async function loadAdjustments(client: Db, driverId: string, month: YearMonth) {
  const range = monthRange(month);
  const [inMonth, material, history] = await Promise.all([
    client.monthlyAdjustment.findMany({
      where: { driverId, month, type: { not: "MATERIAL_PENDIENTE" } },
      orderBy: { date: "asc" },
    }),
    // Material pendiente: afecta a todos los meses desde el deterioro hasta el abono.
    client.monthlyAdjustment.findMany({
      where: { driverId, type: "MATERIAL_PENDIENTE", date: { lt: range.lt } },
      orderBy: { date: "asc" },
    }),
    client.monthlyAdjustment.findMany({
      where: {
        driverId,
        date: { gte: isoToDbDate(`${addMonths(month, -HISTORY_MONTHS)}-01`), lt: range.gte },
      },
    }),
  ]);
  const activeMaterial = material.filter((m) =>
    isMaterialPendingActive(
      { date: dbDateToIso(m.date), settledAt: m.settledAt ? dbDateToIso(m.settledAt) : null },
      month,
    ),
  );
  return { rows: [...inMonth, ...activeMaterial], history };
}

const toInput = (a: {
  id: string;
  type: AdjustmentInput["type"];
  date: Date;
  percent: number | null;
  note: string | null;
}): AdjustmentInput => ({
  id: a.id,
  type: a.type,
  date: dbDateToIso(a.date),
  ...(a.percent === null ? {} : { percent: a.percent }),
  ...(a.note === null ? {} : { note: a.note }),
});

/** Calcula el mes en vivo (sin mirar si está cerrado). */
export async function computeDriverMonthLive(
  driverId: string,
  month: YearMonth,
  client: Db = db(),
): Promise<{
  breakdown: MonthBreakdown;
  configId: string;
  rows: Awaited<ReturnType<typeof loadAdjustments>>["rows"];
}> {
  const config = await getConfigForMonth(month, client);
  const range = monthRange(month);
  const [records, adjustments] = await Promise.all([
    client.dailyRecord.findMany({
      where: { driverId, date: range },
      include: dailyInclude,
      orderBy: { date: "asc" },
    }),
    loadAdjustments(client, driverId, month),
  ]);
  const breakdown = computeMonth(
    {
      month,
      days: records.map(recordToDayInput),
      adjustments: adjustments.rows.map(toInput),
      history: adjustments.history.map(toInput),
    },
    config.values,
  );
  return { breakdown, configId: config.id, rows: adjustments.rows };
}

/** Hoja mensual de un chofer: la copia congelada si el mes está cerrado, o el cálculo en vivo. */
export async function getDriverMonth(driverId: string, month: YearMonth): Promise<DriverMonth> {
  const driver = await db().driver.findUnique({ where: { id: driverId } });
  if (!driver) throw new DomainError("El chofer no existe.");
  const closed = await isMonthClosed(month);

  const adjustmentsRows = async () =>
    (await loadAdjustments(db(), driverId, month)).rows.map((a) => ({
      id: a.id,
      type: a.type,
      date: dbDateToIso(a.date),
      percent: a.percent,
      note: a.note,
      auto: a.auto,
      sourceId: a.sourceId,
      settledAt: a.settledAt ? dbDateToIso(a.settledAt) : null,
      month: a.month,
    }));

  if (closed) {
    const settlement = await db().monthlySettlement.findUnique({
      where: { driverId_month: { driverId, month } },
    });
    if (settlement) {
      const snapshot = settlement.snapshot as unknown as SettlementSnapshot;
      return {
        driverId,
        driverName: snapshot.driverName,
        month,
        closed: true,
        breakdown: snapshot.breakdown,
        adjustmentRows: await adjustmentsRows(),
      };
    }
  }
  const live = await computeDriverMonthLive(driverId, month);
  return {
    driverId,
    driverName: driver.name,
    month,
    closed,
    breakdown: live.breakdown,
    adjustmentRows: await adjustmentsRows(),
  };
}

export interface MonthSummaryRow {
  driverId: string;
  driverName: string;
  active: boolean;
  workedDays: number;
  subtotalCents: number;
  adjustmentsCount: number;
  totalCents: number;
  pendingWarnings: string[];
}

/** Choferes que cuentan en un mes: activos o con datos en ese mes. */
async function driversForMonth(client: Db, month: YearMonth) {
  const range = monthRange(month);
  return client.driver.findMany({
    where: {
      OR: [
        { active: true },
        { dailyRecords: { some: { date: range } } },
        { adjustments: { some: { month } } },
        { settlements: { some: { month } } },
      ],
    },
    orderBy: { name: "asc" },
  });
}

/** Resumen de liquidaciones de todos los choferes en un mes. */
export async function getMonthSummary(
  month: YearMonth,
): Promise<{ closed: boolean; rows: MonthSummaryRow[] }> {
  const closed = await isMonthClosed(month);
  if (closed) {
    const settlements = await db().monthlySettlement.findMany({
      where: { month },
      include: { driver: true },
    });
    const rows = settlements
      .map((s) => {
        const snap = s.snapshot as unknown as SettlementSnapshot;
        return {
          driverId: s.driverId,
          driverName: snap.driverName,
          active: s.driver.active,
          workedDays: snap.breakdown.workedDays,
          subtotalCents: snap.breakdown.subtotalCents,
          adjustmentsCount: snap.breakdown.adjustments.length,
          totalCents: s.totalCents,
          pendingWarnings: snap.breakdown.warnings,
        };
      })
      .sort((a, b) => a.driverName.localeCompare(b.driverName, "es"));
    return { closed, rows };
  }
  const drivers = await driversForMonth(db(), month);
  const rows = await Promise.all(
    drivers.map(async (d) => {
      const { breakdown } = await computeDriverMonthLive(d.id, month);
      return {
        driverId: d.id,
        driverName: d.name,
        active: d.active,
        workedDays: breakdown.workedDays,
        subtotalCents: breakdown.subtotalCents,
        adjustmentsCount: breakdown.adjustments.length,
        totalCents: breakdown.totalCents,
        pendingWarnings: breakdown.warnings,
      };
    }),
  );
  return { closed, rows };
}

/**
 * Cierra el mes: congela el desglose de cada chofer (snapshot), bloquea los partes y marca el
 * periodo como cerrado. Desde ese momento ni la configuración ni la sincronización lo cambian.
 */
export async function closeMonth(
  actor: Actor,
  month: YearMonth,
): Promise<{ drivers: number; totalCents: number }> {
  return db().$transaction(
    async (tx) => {
      if (await isMonthClosed(month, tx)) throw new DomainError(`El mes ${month} ya está cerrado.`);
      const drivers = await driversForMonth(tx, month);
      let totalCents = 0;
      for (const d of drivers) {
        const { breakdown, configId } = await computeDriverMonthLive(d.id, month, tx);
        const snapshot: SettlementSnapshot = { driverName: d.name, configId, breakdown };
        totalCents += breakdown.totalCents;
        await tx.monthlySettlement.upsert({
          where: { driverId_month: { driverId: d.id, month } },
          create: {
            driverId: d.id,
            month,
            snapshot: snapshot as never,
            totalCents: breakdown.totalCents,
            configId,
            closedById: actor.id,
          },
          update: {
            snapshot: snapshot as never,
            totalCents: breakdown.totalCents,
            configId,
            closedById: actor.id,
            closedAt: new Date(),
          },
        });
      }
      await tx.dailyRecord.updateMany({
        where: { date: monthRange(month) },
        data: { status: "LOCKED" },
      });
      await tx.monthlyPeriod.upsert({
        where: { month },
        create: { month, status: "CLOSED", closedAt: new Date(), closedById: actor.id },
        update: { status: "CLOSED", closedAt: new Date(), closedById: actor.id },
      });
      await audit(tx, actor, [
        {
          action: "month.close",
          entity: "MonthlyPeriod",
          entityId: month,
          after: { drivers: drivers.length, totalCents },
        },
      ]);
      return { drivers: drivers.length, totalCents };
    },
    { timeout: 60_000 },
  );
}

/** Reabre un mes cerrado (solo admin, con motivo). Las liquidaciones congeladas se descartan. */
export async function reopenMonth(actor: Actor, month: YearMonth, reason: string): Promise<void> {
  const trimmed = reason.trim();
  if (trimmed.length < 5)
    throw new DomainError("Indica el motivo de la reapertura (mín. 5 caracteres).");
  await db().$transaction(
    async (tx) => {
      if (!(await isMonthClosed(month, tx)))
        throw new DomainError(`El mes ${month} no está cerrado.`);
      const settlements = await tx.monthlySettlement.findMany({ where: { month } });
      await tx.monthlySettlement.deleteMany({ where: { month } });
      const range = monthRange(month);
      const locked = await tx.dailyRecord.findMany({
        where: { date: range },
        select: { id: true, reviewedAt: true, syncedAt: true },
      });
      for (const r of locked) {
        await tx.dailyRecord.update({
          where: { id: r.id },
          data: { status: r.reviewedAt ? "REVIEWED" : r.syncedAt ? "AUTO_FILLED" : "PENDING" },
        });
      }
      await tx.monthlyPeriod.update({
        where: { month },
        data: {
          status: "OPEN",
          reopenedAt: new Date(),
          reopenedById: actor.id,
          reopenReason: trimmed,
        },
      });
      await audit(tx, actor, [
        {
          action: "month.reopen",
          entity: "MonthlyPeriod",
          entityId: month,
          before: settlements.map((s) => ({ driverId: s.driverId, totalCents: s.totalCents })),
          after: null,
          reason: trimmed,
        },
      ]);
    },
    { timeout: 60_000 },
  );
}
