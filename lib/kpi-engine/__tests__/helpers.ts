import { DEFAULT_KPI_CONFIG, type KpiConfig } from "../config";
import type { DayInput } from "../types";

/** Día "perfecto": camión de 19 palés, 26 entregas, ciudad, todo en hora y todo OK. */
export function makeDay(overrides: Partial<DayInput> = {}): DayInput {
  return {
    date: "2026-12-01",
    worked: true,
    truckPallets: 19,
    deliveries: 26,
    pendingDeliveries: 0,
    justifiedPendingDeliveries: 0,
    transitType: "CITY",
    zone: "ORIENTE",
    loadingMinutes: 45,
    platformExcessMinutes: null,
    unloadingMinutes: null,
    plannedEndMinutes: 18 * 60,
    actualEndMinutes: 18 * 60,
    overtimeMinutes: 0,
    manual: {
      TRUCK_CARE: { status: "OK", incidents: 0 },
      APPS: { status: "OK", incidents: 0 },
      GOODS_INCIDENTS: { status: "OK", incidents: 0 },
      CUSTOMER_INCIDENTS: { status: "OK", incidents: 0 },
      MATERIAL_CARE: { status: "OK", incidents: 0 },
      PERSONAL_APPEARANCE: { status: "OK", incidents: 0 },
    },
    ...overrides,
  };
}

/** Copia de la config por defecto con cambios. */
export function config(mutate: (c: KpiConfig) => void = () => {}): KpiConfig {
  const c = structuredClone(DEFAULT_KPI_CONFIG);
  mutate(c);
  return c;
}

/** Importe máximo de un día perfecto con la config por defecto y divisor 21 (40,42 €). */
export const PERFECT_DAY_CENTS = 476 * 6 + 238 * 2 + 142 * 5;
