import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { type KpiConfig, parseKpiConfig } from "@/lib/kpi-engine/config";
import type { YearMonth } from "@/lib/kpi-engine/types";
import { type Actor, audit } from "@/lib/server/audit";
import type { Db } from "@/lib/server/db-types";

export interface ConfigVersion {
  id: string;
  effectiveMonth: YearMonth;
  values: KpiConfig;
  note: string | null;
  createdAt: Date;
}

function toVersion(row: {
  id: string;
  effectiveFrom: Date;
  values: unknown;
  note: string | null;
  createdAt: Date;
}): ConfigVersion {
  return {
    id: row.id,
    effectiveMonth: dbDateToIso(row.effectiveFrom).slice(0, 7),
    values: parseKpiConfig(row.values),
    note: row.note,
    createdAt: row.createdAt,
  };
}

/** Configuración vigente en un mes (la última con vigencia ≤ día 1 del mes). */
export async function getConfigForMonth(
  month: YearMonth,
  client: Db = db(),
): Promise<ConfigVersion> {
  const row = await client.kpiConfig.findFirst({
    where: { effectiveFrom: { lte: isoToDbDate(`${month}-01`) } },
    orderBy: { effectiveFrom: "desc" },
  });
  if (!row) {
    throw new DomainError(
      `No hay configuración de importes vigente para ${month}. Crea una en Configuración.`,
    );
  }
  return toVersion(row);
}

export async function listConfigVersions(): Promise<ConfigVersion[]> {
  const rows = await db().kpiConfig.findMany({ orderBy: { effectiveFrom: "desc" } });
  return rows.map(toVersion);
}

/** Crea (o sustituye) la versión de configuración que entra en vigor en un mes. */
export async function saveConfigVersion(
  actor: Actor,
  input: { effectiveMonth: YearMonth; values: unknown; note?: string | null },
): Promise<ConfigVersion> {
  const values = parseKpiConfig(input.values);
  const effectiveFrom = isoToDbDate(`${input.effectiveMonth}-01`);
  return db().$transaction(async (tx) => {
    const existing = await tx.kpiConfig.findUnique({ where: { effectiveFrom } });
    const row = existing
      ? await tx.kpiConfig.update({
          where: { id: existing.id },
          data: { values, note: input.note ?? null, createdById: actor.id },
        })
      : await tx.kpiConfig.create({
          data: { effectiveFrom, values, note: input.note ?? null, createdById: actor.id },
        });
    await audit(tx, actor, [
      {
        action: existing ? "config.update" : "config.create",
        entity: "KpiConfig",
        entityId: row.id,
        before: existing?.values ?? null,
        after: values,
        reason: input.note ?? null,
      },
    ]);
    return toVersion(row);
  });
}
