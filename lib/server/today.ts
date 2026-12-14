import "server-only";
import { db } from "@/lib/db";
import { isoToDbDate } from "@/lib/dates";
import { monthOf } from "@/lib/kpi-engine/calendar";
import { dayDivisor } from "@/lib/kpi-engine/calendar";
import { computeDay } from "@/lib/kpi-engine/day";
import { MANUAL_KPI_KEYS } from "@/lib/kpi-engine/types";
import { dailyInclude, recordToDayInput } from "@/lib/server/daily";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { isMonthClosed } from "@/lib/server/periods";

export type DriverDayStatus = "COMPLETE" | "TO_REVIEW" | "INCIDENTS" | "NO_SYNC" | "NOT_WORKED";

export interface DriverDayRow {
  driverId: string;
  driverName: string;
  status: DriverDayStatus;
  totalCents: number | null;
  incidents: number;
  pendingManual: number;
  truckPlate: string | null;
  deliveries: number | null;
  unmapped: Array<"OptimoRoute" | "Sesame">;
  manuallyOverridden: number;
}

export async function getDayOverview(date: string) {
  const month = monthOf(date);
  const [drivers, records, closed, config, lastSync] = await Promise.all([
    db().driver.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db().dailyRecord.findMany({ where: { date: isoToDbDate(date) }, include: dailyInclude }),
    isMonthClosed(month),
    getConfigForMonth(month).catch(() => null),
    db().syncRun.findFirst({ where: { date: isoToDbDate(date) }, orderBy: { startedAt: "desc" } }),
  ]);
  const byDriver = new Map(records.map((r) => [r.driverId, r]));
  const divisor = config ? dayDivisor(month, config.values) : null;

  const rows: DriverDayRow[] = drivers.map((d) => {
    const record = byDriver.get(d.id);
    const unmapped: DriverDayRow["unmapped"] = [];
    if (!d.optimorouteDriverId) unmapped.push("OptimoRoute");
    if (!d.sesameEmployeeId) unmapped.push("Sesame");
    if (!record) {
      return {
        driverId: d.id,
        driverName: d.name,
        status: "NO_SYNC",
        totalCents: null,
        incidents: 0,
        pendingManual: MANUAL_KPI_KEYS.length,
        truckPlate: null,
        deliveries: null,
        unmapped,
        manuallyOverridden: 0,
      };
    }
    const manualIncidents = record.manualEntries
      .filter((e) => e.status === "INCIDENT")
      .reduce((n, e) => n + Math.max(1, e.incidents), 0);
    const unjustified = Math.max(
      0,
      (record.pendingDeliveries ?? 0) - (record.justifiedPendingDeliveries ?? 0),
    );
    const incidents = manualIncidents + unjustified;
    const pendingManual = record.worked ? MANUAL_KPI_KEYS.length - record.manualEntries.length : 0;
    const status: DriverDayStatus = !record.worked
      ? "NOT_WORKED"
      : incidents > 0
        ? "INCIDENTS"
        : pendingManual > 0
          ? "TO_REVIEW"
          : "COMPLETE";
    const totalCents =
      config && divisor
        ? computeDay(recordToDayInput(record), config.values, divisor).totalCents
        : null;
    return {
      driverId: d.id,
      driverName: d.name,
      status,
      totalCents,
      incidents,
      pendingManual,
      truckPlate: record.truck?.plate ?? null,
      deliveries: record.deliveries,
      unmapped,
      manuallyOverridden: record.manuallyOverridden.length,
    };
  });
  return { rows, closed, hasConfig: config !== null, lastSync };
}
