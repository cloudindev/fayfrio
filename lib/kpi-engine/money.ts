import type { Cents } from "./types";

function assertCents(value: number, name: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${name} debe ser un entero en céntimos (recibido ${value})`);
  }
}

/**
 * Importe diario de un KPI: mensual / divisor, TRUNCADO a céntimo (nunca redondeado).
 * 3000 / 21 = 142 (1,42 €) · 5000 / 21 = 238 · 10000 / 21 = 476.
 */
export function dailyAmount(monthlyCents: Cents, divisor: number): Cents {
  assertCents(monthlyCents, "monthlyCents");
  if (!Number.isInteger(divisor) || divisor < 1) {
    throw new RangeError(`El divisor debe ser un entero ≥ 1 (recibido ${divisor})`);
  }
  return Math.floor(monthlyCents / divisor);
}

/** Aplica una reducción porcentual truncando el resultado a céntimo. 1000 − 25 % = 750. */
export function reduceByPercent(amountCents: Cents, percent: number): Cents {
  assertCents(amountCents, "amountCents");
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError(`Porcentaje fuera de rango: ${percent}`);
  }
  return Math.floor((amountCents * (100 - percent)) / 100);
}

/** Nº de tramos de `blockMinutes` en un exceso, tras restar la tolerancia. */
export function countBlocks(
  minutes: number,
  blockMinutes: number,
  toleranceMinutes: number,
  rounding: "CEIL" | "FLOOR",
): number {
  const excess = Math.max(0, minutes - toleranceMinutes);
  if (excess === 0) return 0;
  return rounding === "CEIL" ? Math.ceil(excess / blockMinutes) : Math.floor(excess / blockMinutes);
}
