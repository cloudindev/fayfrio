import { describe, expect, it } from "vitest";
import { DEFAULT_KPI_CONFIG, kpiConfigSchema, parseKpiConfig } from "../config";
import { config } from "./helpers";

const issues = (c: unknown) => {
  const r = kpiConfigSchema.safeParse(c);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("configuración del motor", () => {
  it("la configuración por defecto (hoja de FayFrio) es válida", () => {
    expect(parseKpiConfig(DEFAULT_KPI_CONFIG)).toEqual(DEFAULT_KPI_CONFIG);
  });

  it("valores por defecto de los pendientes", () => {
    expect(DEFAULT_KPI_CONFIG.dayDivisorMode).toBe("FIXED");
    expect(DEFAULT_KPI_CONFIG.fixedDivisor).toBe(21);
    expect(DEFAULT_KPI_CONFIG.kpis.LOADING.mode).toBe("PLATFORM_EXCESS");
    expect(DEFAULT_KPI_CONFIG.kpis.END_OF_DAY.direction).toBe("BOTH");
    expect(DEFAULT_KPI_CONFIG.monthlyFloorZero).toBe(true);
    expect(DEFAULT_KPI_CONFIG.kpis.DELIVERIES.tiers.at(-1)).toEqual({
      min: 26,
      max: null,
      monthlyCents: 10000,
    });
  });

  it("los tramos de entregas deben ser contiguos desde 0 y acabar sin tope", () => {
    expect(issues(config((c) => (c.kpis.DELIVERIES.tiers[0]!.min = 1)))).toContain(
      "El primer tramo debe empezar en 0 entregas",
    );
    expect(issues(config((c) => (c.kpis.DELIVERIES.tiers[1]!.min = 11)))).toContain(
      "El tramo 2 debe empezar justo después del tramo 1",
    );
    expect(issues(config((c) => (c.kpis.DELIVERIES.tiers[4]!.max = 40)))).toContain(
      "El último tramo no debe tener máximo",
    );
    expect(
      issues(
        config(
          (c) =>
            (c.kpis.DELIVERIES.tiers = [
              { min: 0, max: null, monthlyCents: 1 },
              { min: 5, max: null, monthlyCents: 2 },
            ]),
        ),
      ),
    ).toContain("El tramo 2 debe empezar justo después del tramo 1");
    expect(
      issues(
        config(
          (c) =>
            (c.kpis.DELIVERIES.tiers = [
              { min: 0, max: 5, monthlyCents: 1 },
              { min: 6, max: 3, monthlyCents: 2 },
            ]),
        ),
      ),
    ).toContain("El máximo del tramo es menor que el mínimo");
  });

  it("exige importe para todos los tamaños de camión y zonas", () => {
    expect(issues(config((c) => delete c.kpis.TRUCK_TYPE.amountsByPallets["19"]))).not.toHaveLength(
      0,
    );
    expect(
      issues(config((c) => delete (c.kpis.ZONE.amountsByZone as Record<string, number>).OCCIDENTE)),
    ).not.toHaveLength(0);
  });

  it("rechaza importes negativos, decimales y porcentajes fuera de rango", () => {
    expect(issues(config((c) => (c.kpis.APPS.monthlyCents = -1)))).not.toHaveLength(0);
    expect(issues(config((c) => (c.kpis.APPS.monthlyCents = 1.5)))).not.toHaveLength(0);
    expect(issues(config((c) => (c.adjustmentPercents.GOLPE = 120)))).not.toHaveLength(0);
    expect(() => parseKpiConfig({})).toThrow();
  });
});
