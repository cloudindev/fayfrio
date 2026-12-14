import type { MonthBreakdown } from "@/lib/kpi-engine/types";

/** Datos de una liquidación cerrada, listos para exportar. */
export interface SettlementExport {
  month: string;
  monthLabel: string;
  closedAt: Date | null;
  generatedAt: Date;
  drivers: Array<{ driverId: string; driverName: string; breakdown: MonthBreakdown }>;
}
