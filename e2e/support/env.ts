export const E2E_PASSWORD = "E2e-Contraseña-Segura-1";
export const USERS = {
  admin: "admin@fayfrio.local",
  traffic: "trafico@fayfrio.local",
  driver: "chofer1@fayfrio.local",
} as const;
export const ADMIN_STATE = "e2e/.auth/admin.json";
export const ADMIN_SECRET_FILE = "e2e/.auth/admin-totp.txt";

/** Mes anterior al actual (en Madrid): el seed de demo tiene partes ese mes. */
export function previousMonth(now = new Date()): string {
  const [y, m] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
  })
    .format(now)
    .split("-")
    .map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
export function todayMadrid(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(now);
}
