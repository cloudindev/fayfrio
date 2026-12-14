import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

export const auditFilterSchema = z.object({
  entidad: z.string().trim().max(50).optional().catch(undefined),
  accion: z.string().trim().max(50).optional().catch(undefined),
  usuario: z.string().trim().max(120).optional().catch(undefined),
  desde: z.iso.date().optional().catch(undefined),
  hasta: z.iso.date().optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
});
export type AuditFilter = z.infer<typeof auditFilterSchema>;

export const AUDIT_ENTITIES = [
  "DailyRecord",
  "ManualKpiEntry",
  "MonthlyAdjustment",
  "MonthlyPeriod",
  "KpiConfig",
  "Driver",
  "Truck",
  "User",
  "AppSetting",
  "IntegrationCredential",
  "SyncRun",
] as const;

/** Instante de medianoche de Madrid para una fecha (aprox. con el offset del propio día). */
function madridMidnight(date: string): Date {
  const utc = new Date(`${date}T00:00:00Z`);
  const offset = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    timeZoneName: "shortOffset",
  })
    .formatToParts(utc)
    .find((p) => p.type === "timeZoneName")?.value;
  const hours = Number(offset?.replace("GMT", "") || 0);
  return new Date(utc.getTime() - hours * 3600_000);
}

export function auditWhere(f: AuditFilter): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};
  if (f.entidad) where.entity = f.entidad;
  if (f.accion) where.action = { startsWith: f.accion };
  if (f.usuario) where.userEmail = { contains: f.usuario, mode: "insensitive" };
  if (f.desde || f.hasta) {
    where.createdAt = {
      ...(f.desde ? { gte: madridMidnight(f.desde) } : {}),
      ...(f.hasta ? { lt: new Date(madridMidnight(f.hasta).getTime() + 24 * 3600_000) } : {}),
    };
  }
  return where;
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(f: AuditFilter) {
  const where = auditWhere(f);
  const page = f.pagina ?? 1;
  const [rows, total] = await Promise.all([
    db().auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
    }),
    db().auditLog.count({ where }),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}
