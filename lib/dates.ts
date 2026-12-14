/**
 * Fechas de negocio en hora de Madrid. En BD se guardan como DATE (sin hora): Prisma las
 * devuelve como Date a las 00:00 UTC, así que convertimos siempre por la parte UTC.
 */
import { addMonths, isValidIsoDate, parseYearMonth } from "@/lib/kpi-engine/calendar";
import type { IsoDate, YearMonth } from "@/lib/kpi-engine/types";

export const TIME_ZONE = "Europe/Madrid";

const isoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha de hoy en Madrid ("YYYY-MM-DD"). */
export function todayInMadrid(now: Date = new Date()): IsoDate {
  return isoFormatter.format(now);
}

/** Día anterior a una fecha ISO. */
export function previousDay(date: IsoDate): IsoDate {
  const d = isoToDbDate(date);
  d.setUTCDate(d.getUTCDate() - 1);
  return dbDateToIso(d);
}

export function nextDay(date: IsoDate): IsoDate {
  const d = isoToDbDate(date);
  d.setUTCDate(d.getUTCDate() + 1);
  return dbDateToIso(d);
}

/** Hora (0–23) en Madrid. */
export function hourInMadrid(now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}

export function isoToDbDate(date: IsoDate): Date {
  if (!isValidIsoDate(date)) throw new RangeError(`Fecha inválida: ${date}`);
  return new Date(`${date}T00:00:00.000Z`);
}

export function dbDateToIso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function currentMonth(now: Date = new Date()): YearMonth {
  return todayInMadrid(now).slice(0, 7);
}

/** Rango [primer día, primer día del mes siguiente) como Date de BD. */
export function monthRange(month: YearMonth): { gte: Date; lt: Date } {
  parseYearMonth(month);
  return { gte: isoToDbDate(`${month}-01`), lt: isoToDbDate(`${addMonths(month, 1)}-01`) };
}

export function isValidMonth(value: string): boolean {
  try {
    parseYearMonth(value);
    return true;
  } catch {
    return false;
  }
}

/** "HH:MM" → minutos desde las 00:00 (null si vacío o inválido). */
export function hhmmToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Minutos desde las 00:00 → "HH:MM". */
export function minutesToHhmm(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "";
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

const monthLabelFormatter = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-12" → "diciembre de 2026" */
export function monthLabel(month: YearMonth): string {
  return monthLabelFormatter.format(isoToDbDate(`${month}-01`));
}

const dayLabelFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** "2026-12-14" → "lunes, 14 de diciembre" */
export function dayLabel(date: IsoDate): string {
  return dayLabelFormatter.format(isoToDbDate(date));
}

const shortWeekday = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" });

/** "2026-12-14" → "lu" */
export function weekdayShort(date: IsoDate): string {
  return shortWeekday.format(isoToDbDate(date)).slice(0, 2);
}

/** Minutos de un instante respecto a las 00:00 (hora de Madrid) del día `date` (pueden pasar de 1440). */
export function minutesInMadrid(instant: Date, date: IsoDate): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const local = `${get("year")}-${get("month")}-${get("day")}`;
  const days = Math.round(
    (Date.parse(`${local}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000,
  );
  return days * 1440 + Number(get("hour")) * 60 + Number(get("minute"));
}
