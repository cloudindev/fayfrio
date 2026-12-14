import "server-only";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import type { YearMonth } from "@/lib/kpi-engine/types";
import type { Db } from "@/lib/server/db-types";

export async function isMonthClosed(month: YearMonth, client: Db = db()): Promise<boolean> {
  const period = await client.monthlyPeriod.findUnique({ where: { month } });
  return period?.status === "CLOSED";
}

/** Lanza un error de negocio si el mes está cerrado (un mes cerrado es inmutable). */
export async function assertMonthOpen(month: YearMonth, client: Db = db()): Promise<void> {
  if (await isMonthClosed(month, client)) {
    throw new DomainError(`El mes ${month} está cerrado: no se puede modificar.`);
  }
}

export async function getPeriod(month: YearMonth) {
  return db().monthlyPeriod.findUnique({ where: { month } });
}
