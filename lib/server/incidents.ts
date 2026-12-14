import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate } from "@/lib/dates";
import { addMonthsToDate } from "@/lib/kpi-engine/calendar";
import { ADJUSTMENT_LABELS, MANUAL_KPI_LABELS } from "@/lib/kpi-engine/config";
import type { ManualKpiKey } from "@/lib/kpi-engine/types";
import { getConfigForMonth } from "@/lib/server/kpi-config";

export interface IncidentItem {
  date: string;
  kind: "KPI" | "ADJUSTMENT" | "DELIVERIES";
  label: string;
  detail: string | null;
  incidents: number;
  photoKey: string | null;
}

/**
 * Historial de incidencias de un chofer en los últimos N meses, con avisos de reiteración:
 * dos golpes/roturas en la ventana configurada, o el mismo KPI con incidencias repetidas.
 */
export async function getIncidentHistory(driverId: string, months: number, today: string) {
  const from = addMonthsToDate(today, -months);
  const [records, adjustments, config] = await Promise.all([
    db().dailyRecord.findMany({
      where: { driverId, date: { gte: isoToDbDate(from), lte: isoToDbDate(today) } },
      include: { manualEntries: { where: { status: "INCIDENT" } } },
      orderBy: { date: "desc" },
    }),
    db().monthlyAdjustment.findMany({
      where: { driverId, auto: false, date: { gte: isoToDbDate(from), lte: isoToDbDate(today) } },
      orderBy: { date: "desc" },
    }),
    getConfigForMonth(today.slice(0, 7)).catch(() => null),
  ]);

  const items: IncidentItem[] = [];
  const perKpi = new Map<ManualKpiKey, number>();
  for (const r of records) {
    const date = dbDateToIso(r.date);
    for (const e of r.manualEntries) {
      items.push({
        date,
        kind: "KPI",
        label: MANUAL_KPI_LABELS[e.kpi],
        detail: e.note,
        incidents: Math.max(1, e.incidents),
        photoKey: e.photoKey,
      });
      perKpi.set(e.kpi, (perKpi.get(e.kpi) ?? 0) + Math.max(1, e.incidents));
    }
    const unjustified = Math.max(
      0,
      (r.pendingDeliveries ?? 0) - (r.justifiedPendingDeliveries ?? 0),
    );
    if (unjustified > 0) {
      items.push({
        date,
        kind: "DELIVERIES",
        label: "Entregas pendientes sin justificar",
        detail: r.pendingReasons,
        incidents: unjustified,
        photoKey: null,
      });
    }
  }
  for (const a of adjustments) {
    items.push({
      date: dbDateToIso(a.date),
      kind: "ADJUSTMENT",
      label: ADJUSTMENT_LABELS[a.type],
      detail: a.note,
      incidents: 1,
      photoKey: null,
    });
  }
  items.sort((a, b) => b.date.localeCompare(a.date));

  const warnings: string[] = [];
  const reiteration = config?.values.reiteration;
  if (reiteration) {
    const events = adjustments
      .filter((a) => reiteration.types.includes(a.type))
      .map((a) => dbDateToIso(a.date))
      .sort();
    for (let i = 1; i < events.length; i++) {
      if (events[i]! < addMonthsToDate(events[i - 1]!, reiteration.windowMonths)) {
        warnings.push(
          `Reiteración: ${events.length} golpes/roturas, dos de ellos en menos de ${reiteration.windowMonths} meses (${events[i - 1]} y ${events[i]}).`,
        );
        break;
      }
    }
  }
  for (const [kpi, n] of perKpi) {
    if (n >= 3) warnings.push(`${MANUAL_KPI_LABELS[kpi]}: ${n} incidencias en ${months} meses.`);
  }
  return { items, warnings, from };
}
