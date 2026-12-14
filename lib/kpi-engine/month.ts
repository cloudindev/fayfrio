import { applyAdjustments, detectReiteration } from "./adjustments";
import { dayDivisor, monthOf, parseYearMonth } from "./calendar";
import type { KpiConfig } from "./config";
import { computeDay } from "./day";
import { KPI_KEYS, type KpiKey, type MonthBreakdown, type MonthInput } from "./types";

/**
 * Calcula el mes de un chofer: matriz días × KPIs, penalizaciones, subtotal,
 * ajustes mensuales (en orden) y total final.
 */
export function computeMonth(input: MonthInput, config: KpiConfig): MonthBreakdown {
  parseYearMonth(input.month);
  const warnings: string[] = [];
  const divisor = dayDivisor(input.month, config);

  const seen = new Set<string>();
  for (const day of input.days) {
    if (monthOf(day.date) !== input.month) {
      throw new RangeError(`El día ${day.date} no pertenece al mes ${input.month}`);
    }
    if (seen.has(day.date)) throw new RangeError(`Día duplicado: ${day.date}`);
    seen.add(day.date);
  }

  const days = [...input.days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => computeDay(day, config, divisor));

  const kpiTotals = Object.fromEntries(KPI_KEYS.map((k) => [k, 0])) as Record<KpiKey, number>;
  let earnedCents = 0;
  let penaltyCents = 0;
  let subtotalCents = 0;
  let pending = 0;
  for (const day of days) {
    earnedCents += day.earnedCents;
    penaltyCents += day.penaltyCents;
    subtotalCents += day.totalCents;
    for (const kpi of KPI_KEYS) {
      kpiTotals[kpi] += day.cells[kpi].amountCents;
      if (day.cells[kpi].status === "PENDING") pending++;
    }
  }
  const workedDays = days.filter((d) => d.worked).length;
  if (pending > 0) warnings.push(`${pending} valoración(es) manual(es) pendiente(s)`);

  const baseCents = config.monthlyFloorZero ? Math.max(0, subtotalCents) : subtotalCents;
  if (baseCents !== subtotalCents) {
    warnings.push("El subtotal era negativo: se aplica el suelo de 0 € al mes");
  }

  const reiteration = detectReiteration(input.month, input.adjustments, input.history, config);
  const adjustments = [
    ...input.adjustments,
    ...(reiteration ? [{ ...reiteration, auto: true }] : []),
  ];
  const { applied, totalCents } = applyAdjustments(baseCents, adjustments, config);

  return {
    month: input.month,
    divisor,
    days,
    workedDays,
    kpiTotals,
    earnedCents,
    penaltyCents,
    subtotalCents,
    baseCents,
    adjustments: applied,
    totalCents,
    warnings,
  };
}
