import type { KpiConfig } from "./config";
import type { IsoDate, YearMonth } from "./types";

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function parseYearMonth(month: YearMonth): { year: number; month: number } {
  const m = MONTH_RE.exec(month);
  if (!m) throw new RangeError(`Mes inválido: "${month}" (formato YYYY-MM)`);
  return { year: Number(m[1]), month: Number(m[2]) };
}

export function isValidIsoDate(date: string): boolean {
  const m = DATE_RE.exec(date);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDate() === Number(m[3]);
}

function assertIsoDate(date: string): void {
  if (!isValidIsoDate(date)) throw new RangeError(`Fecha inválida: "${date}" (formato YYYY-MM-DD)`);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function daysInMonth(month: YearMonth): number {
  const { year, month: m } = parseYearMonth(month);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

/** Todas las fechas del mes, en orden. */
export function monthDates(month: YearMonth): IsoDate[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad(i + 1)}`);
}

export function monthOf(date: IsoDate): YearMonth {
  assertIsoDate(date);
  return date.slice(0, 7);
}

/** 0 = domingo … 6 = sábado. */
export function weekday(date: IsoDate): number {
  assertIsoDate(date);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Suma (o resta) meses a un mes "YYYY-MM". */
export function addMonths(month: YearMonth, delta: number): YearMonth {
  const { year, month: m } = parseYearMonth(month);
  const index = year * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** Suma meses a una fecha; si el día no existe en el mes destino, usa el último día. */
export function addMonthsToDate(date: IsoDate, delta: number): IsoDate {
  const target = addMonths(monthOf(date), delta);
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(target));
  return `${target}-${pad(day)}`;
}

/** Días laborables del mes según la configuración (días de la semana y festivos). */
export function workingDaysInMonth(month: YearMonth, config: KpiConfig): number {
  const holidays = new Set(config.holidays);
  return monthDates(month).filter(
    (d) => config.workingWeekdays.includes(weekday(d)) && !holidays.has(d),
  ).length;
}

/** Divisor del prorrateo diario: 21 fijo o días laborables reales (mínimo 1). */
export function dayDivisor(month: YearMonth, config: KpiConfig): number {
  if (config.dayDivisorMode === "FIXED") return config.fixedDivisor;
  return Math.max(1, workingDaysInMonth(month, config));
}
