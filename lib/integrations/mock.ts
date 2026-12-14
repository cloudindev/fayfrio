import type { OptimoRouteClient, SesameClient } from "@/lib/integrations/types";

/** Hash determinista (FNV-1a) → [0, 1): mismos datos para el mismo chofer y día. */
function rand(seed: string): () => number {
  let h = 0x811c9dc5;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };
}
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

/**
 * Proveedores simulados (INTEGRATIONS_MODE=mock): datos verosímiles para los choferes y camiones
 * mapeados, sin llamar a ninguna API. Sirven para desarrollo, demo y E2E.
 */
export function createMockOptimoRoute(
  drivers: Array<{ key: string; vehicleKey: string | null }>,
): OptimoRouteClient {
  return {
    async ping() {},
    async getDay(date, { serviceMinutes }) {
      if (isWeekend(date)) return [];
      return drivers
        .map((d) => {
          const r = rand(`or:${d.key}:${date}`);
          if (r() < 0.05) return null; // no trabaja
          const pending = r() > 0.9 ? 1 : 0;
          const plannedEnd = 15 * 60 + Math.floor(r() * 8) * 15;
          return {
            driverKey: d.key,
            driverName: null,
            vehicleKey: d.vehicleKey,
            deliveries: 8 + Math.floor(r() * 22),
            pendingDeliveries: pending,
            pendingReasons: pending ? "Cliente cerrado" : null,
            plannedEndMinutes: plannedEnd + serviceMinutes,
            actualEndMinutes:
              plannedEnd + serviceMinutes + (r() > 0.7 ? Math.floor(r() * 40) - 10 : 0),
          };
        })
        .filter((x) => x !== null);
    },
  };
}

export function createMockSesame(): SesameClient {
  return {
    async ping() {},
    async listEmployees() {
      return [];
    },
    async getWorkedHours(date, employeeIds) {
      if (isWeekend(date)) return [];
      return employeeIds.map((employeeId) => {
        const r = rand(`ses:${employeeId}:${date}`);
        const toWork = 8 * 3600;
        return {
          employeeId,
          secondsToWork: toWork,
          secondsWorked: toWork + (r() > 0.85 ? Math.floor(r() * 60) * 60 : 0),
        };
      });
    },
  };
}
