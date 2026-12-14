import "server-only";
import { db } from "@/lib/db";
import { monthLabel } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { SettlementExport } from "@/lib/export/types";
import type { SettlementSnapshot } from "@/lib/server/months";
import { getPeriod } from "@/lib/server/periods";

/** Liquidación congelada de un mes cerrado (solo se exportan meses cerrados). */
export async function loadSettlementExport(month: string): Promise<SettlementExport> {
  const period = await getPeriod(month);
  if (period?.status !== "CLOSED") throw new DomainError("Solo se pueden exportar meses cerrados.");
  const settlements = await db().monthlySettlement.findMany({ where: { month } });
  const drivers = settlements
    .map((s) => {
      const snap = s.snapshot as unknown as SettlementSnapshot;
      return { driverId: s.driverId, driverName: snap.driverName, breakdown: snap.breakdown };
    })
    .sort((a, b) => a.driverName.localeCompare(b.driverName, "es"));
  return {
    month,
    monthLabel: monthLabel(month),
    closedAt: period.closedAt,
    generatedAt: new Date(),
    drivers,
  };
}
