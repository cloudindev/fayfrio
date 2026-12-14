import { ADJUSTMENT_LABELS, type KpiConfig } from "./config";
import { addMonths, addMonthsToDate, monthOf, parseYearMonth } from "./calendar";
import { reduceByPercent } from "./money";
import type {
  AdjustmentInput,
  AdjustmentType,
  AppliedAdjustment,
  Cents,
  IsoDate,
  YearMonth,
} from "./types";

/** Orden en que se aplican los ajustes sobre el total mensual. */
export const ADJUSTMENT_ORDER: readonly AdjustmentType[] = [
  "GOLPE",
  "ROTURA",
  "REITERACION",
  "INFRACCION_LEVE",
  "INFRACCION_GRAVE",
  "SUSPENSION",
  "REGISTRO_ERRONEO",
  "MATERIAL_PENDIENTE",
];

/** Porcentaje que resta un ajuste. La infracción leve la elige el admin, con tope. */
export function adjustmentPercent(adjustment: AdjustmentInput, config: KpiConfig): number {
  const p = config.adjustmentPercents;
  if (adjustment.type === "INFRACCION_LEVE") {
    const chosen = adjustment.percent ?? p.INFRACCION_LEVE_MAX;
    return Math.min(Math.max(0, Math.trunc(chosen)), p.INFRACCION_LEVE_MAX);
  }
  return p[adjustment.type];
}

/** Meses afectados por una sanción que empieza en `startMonth` (suspensión y registro erróneo). */
export function sanctionMonths(
  type: AdjustmentType,
  startMonth: YearMonth,
  config: KpiConfig,
): YearMonth[] {
  parseYearMonth(startMonth);
  const length =
    type === "SUSPENSION" || type === "REGISTRO_ERRONEO" ? config.sanctionMonths[type] : 1;
  return Array.from({ length }, (_, i) => addMonths(startMonth, i));
}

/**
 * Material corporativo pendiente de abonar: anula la bonificación de cada mes desde la fecha del
 * deterioro hasta el mes en que se abona. Si se abona antes de acabar un mes, ese mes ya cobra.
 */
export function isMaterialPendingActive(
  item: { date: IsoDate; settledAt: IsoDate | null },
  month: YearMonth,
): boolean {
  if (monthOf(item.date) > month) return false;
  return item.settledAt === null || monthOf(item.settledAt) > month;
}

/**
 * Reiteración: dos golpes/roturas (tipos configurables) en menos de N meses.
 * Devuelve el ajuste automático para el mes, o null. No duplica uno manual.
 */
export function detectReiteration(
  month: YearMonth,
  adjustments: AdjustmentInput[],
  history: AdjustmentInput[],
  config: KpiConfig,
): AdjustmentInput | null {
  const { auto, types, windowMonths } = config.reiteration;
  if (!auto) return null;
  if (adjustments.some((a) => a.type === "REITERACION")) return null;
  const counts = (a: AdjustmentInput) => types.includes(a.type);
  const current = adjustments.filter((a) => counts(a) && monthOf(a.date) === month);
  const all = [...history.filter(counts), ...adjustments.filter(counts)];
  for (const event of current) {
    const previous = all.find(
      (other) =>
        other !== event &&
        other.date <= event.date &&
        event.date < addMonthsToDate(other.date, windowMonths),
    );
    if (previous) {
      return {
        type: "REITERACION",
        date: event.date,
        note: `${ADJUSTMENT_LABELS[previous.type]} del ${previous.date} y ${ADJUSTMENT_LABELS[event.type].toLowerCase()} del ${event.date}: 2 en menos de ${windowMonths} meses`,
      };
    }
  }
  return null;
}

/** Aplica los ajustes en orden, cada uno sobre el total restante y sin bajar nunca de 0. */
export function applyAdjustments(
  baseCents: Cents,
  adjustments: Array<AdjustmentInput & { auto?: boolean }>,
  config: KpiConfig,
): { applied: AppliedAdjustment[]; totalCents: Cents } {
  const sorted = adjustments
    .map((a, index) => ({ a, index }))
    .sort(
      (x, y) =>
        ADJUSTMENT_ORDER.indexOf(x.a.type) - ADJUSTMENT_ORDER.indexOf(y.a.type) ||
        x.a.date.localeCompare(y.a.date) ||
        x.index - y.index,
    )
    .map(({ a }) => a);

  let remaining = baseCents;
  const applied: AppliedAdjustment[] = [];
  for (const adj of sorted) {
    const percent = adjustmentPercent(adj, config);
    const before = remaining;
    const label = ADJUSTMENT_LABELS[adj.type];
    let reason: string;
    if (before <= 0) {
      reason = `${label}: no hay importe sobre el que aplicar el −${percent} %`;
    } else {
      remaining = reduceByPercent(before, percent);
      reason = `${label}: −${percent} %`;
    }
    if (adj.note) reason += ` (${adj.note})`;
    applied.push({
      ...(adj.id === undefined ? {} : { id: adj.id }),
      type: adj.type,
      percent,
      beforeCents: before,
      afterCents: remaining,
      auto: adj.auto ?? false,
      reason,
    });
  }
  return { applied, totalCents: remaining };
}
