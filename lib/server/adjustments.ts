import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { sanctionMonths } from "@/lib/kpi-engine/adjustments";
import { monthOf } from "@/lib/kpi-engine/calendar";
import { ADJUSTMENT_LABELS } from "@/lib/kpi-engine/config";
import { type Actor, audit } from "@/lib/server/audit";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { assertMonthOpen, isMonthClosed } from "@/lib/server/periods";
import { adjustmentSchema } from "@/lib/validation/adjustment";

/**
 * Crea un ajuste mensual. Suspensión y registro erróneo crean también los ajustes de los meses
 * siguientes (según la configuración), enlazados al original.
 */
export async function createAdjustment(actor: Actor, raw: unknown): Promise<{ months: string[] }> {
  const input = adjustmentSchema.parse(raw);
  const month = monthOf(input.date);
  const config = await getConfigForMonth(month);
  if (
    input.type === "INFRACCION_LEVE" &&
    (input.percent ?? 0) > config.values.adjustmentPercents.INFRACCION_LEVE_MAX
  ) {
    throw new DomainError(
      `La infracción leve no puede pasar del ${config.values.adjustmentPercents.INFRACCION_LEVE_MAX} %.`,
    );
  }
  const months = sanctionMonths(input.type, month, config.values);

  return db().$transaction(async (tx) => {
    await assertMonthOpen(month, tx);
    const driver = await tx.driver.findUnique({ where: { id: input.driverId } });
    if (!driver) throw new DomainError("El chofer no existe.");

    const base = {
      driverId: input.driverId,
      type: input.type,
      percent: input.type === "INFRACCION_LEVE" ? input.percent : null,
      note: input.note,
      createdById: actor.id,
    };
    const original = await tx.monthlyAdjustment.create({
      data: { ...base, month, date: isoToDbDate(input.date) },
    });
    const created = [month];
    for (const m of months.slice(1)) {
      if (await isMonthClosed(m, tx)) continue;
      await tx.monthlyAdjustment.create({
        data: {
          ...base,
          month: m,
          date: isoToDbDate(`${m}-01`),
          auto: true,
          sourceId: original.id,
          note: `${ADJUSTMENT_LABELS[input.type]} desde ${month}${input.note ? ` (${input.note})` : ""}`,
        },
      });
      created.push(m);
    }
    await audit(tx, actor, [
      {
        action: "adjustment.create",
        entity: "MonthlyAdjustment",
        entityId: original.id,
        after: { ...input, months: created },
      },
    ]);
    return { months: created };
  });
}

/** Borra un ajuste (y los meses que generó, si es una sanción). */
export async function deleteAdjustment(
  actor: Actor,
  id: string,
  reason: string | null,
): Promise<void> {
  await db().$transaction(async (tx) => {
    const adj = await tx.monthlyAdjustment.findUnique({
      where: { id },
      include: { derived: true },
    });
    if (!adj) throw new DomainError("El ajuste no existe.");
    if (adj.sourceId) {
      throw new DomainError("Este ajuste lo generó una sanción: borra el ajuste original.");
    }
    for (const m of [adj.month, ...adj.derived.map((d) => d.month)]) await assertMonthOpen(m, tx);
    await tx.monthlyAdjustment.delete({ where: { id } });
    await audit(tx, actor, [
      {
        action: "adjustment.delete",
        entity: "MonthlyAdjustment",
        entityId: id,
        before: {
          type: adj.type,
          date: dbDateToIso(adj.date),
          percent: adj.percent,
          note: adj.note,
          derivedMonths: adj.derived.map((d) => d.month),
        },
        after: null,
        reason,
      },
    ]);
  });
}

/** Marca como abonado un deterioro de material corporativo (deja de anular la bonificación). */
export async function settleMaterial(actor: Actor, id: string, settledAt: string): Promise<void> {
  await db().$transaction(async (tx) => {
    const adj = await tx.monthlyAdjustment.findUnique({ where: { id } });
    if (!adj || adj.type !== "MATERIAL_PENDIENTE")
      throw new DomainError("No es un ajuste de material pendiente.");
    if (settledAt < dbDateToIso(adj.date))
      throw new DomainError("El abono no puede ser anterior al deterioro.");
    await assertMonthOpen(monthOf(settledAt), tx);
    await tx.monthlyAdjustment.update({
      where: { id },
      data: { settledAt: isoToDbDate(settledAt) },
    });
    await audit(tx, actor, [
      {
        action: "adjustment.settle",
        entity: "MonthlyAdjustment",
        entityId: id,
        field: "settledAt",
        before: adj.settledAt ? dbDateToIso(adj.settledAt) : null,
        after: settledAt,
      },
    ]);
  });
}
