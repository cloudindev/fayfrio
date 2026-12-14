/**
 * Formato es-ES para la interfaz. Todo el dinero viaja en céntimos enteros.
 *
 * Nota: con `useGrouping: true`, Intl en es-ES NO agrupa números de 4 cifras
 * (da "1234,56 €") porque la norma CLDR exige mínimo 2 dígitos de agrupación.
 * Usamos `useGrouping: "always"` para obtener "1.234,56 €" como pide la hoja.
 */
export const TIME_ZONE = "Europe/Madrid";
export const LOCALE = "es-ES";

const euroFormatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

/** 123456 → "1.234,56 €" */
export function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`formatCents espera céntimos enteros y recibió ${cents}`);
  }
  // Normaliza a espacio normal (Intl usa espacio duro antes de "€").
  return euroFormatter.format(cents / 100).replace(/ /g, " ");
}

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Fecha en zona Europe/Madrid → "29/09/2026" */
export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

/** Fecha ISO de calendario (sin hora) → "29/09/2026", sin conversiones de zona horaria. */
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Instante en zona Europe/Madrid → "29/09/2026, 14:05" */
export function formatDateTime(date: Date): string {
  return dateTimeFormatter.format(date);
}

/**
 * Importe escrito por el usuario → céntimos. Acepta "30", "30,5", "30,50", "1.234,56", "30.50" y "€".
 * Devuelve null si no es un importe válido (negativos no permitidos).
 */
export function parseEuros(text: string): number | null {
  let t = text.trim().replace(/[\s€]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [int, dec = ""] = t.split(".");
  return Number(int) * 100 + Number(dec.padEnd(2, "0"));
}

/** "noviembre de 2026" → "Noviembre de 2026" (CSS `capitalize` pondría «De» en mayúscula). */
export function upperFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-ES") + text.slice(1);
}
