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
