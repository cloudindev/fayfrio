import { describe, expect, it } from "vitest";
import { monthDates } from "../calendar";
import { computeMonth } from "../month";
import { PERFECT_DAY_CENTS, config, makeDay } from "./helpers";

const workdays = (month: string, count: number) =>
  monthDates(month)
    .filter((d) => {
      const w = new Date(`${d}T12:00:00Z`).getUTCDay();
      return w >= 1 && w <= 5;
    })
    .slice(0, count)
    .map((date) => makeDay({ date }));

const base = { month: "2026-12", adjustments: [], history: [] };

describe("computeMonth", () => {
  it("21 días perfectos = 21 × 40,42 € = 848,82 €", () => {
    const result = computeMonth({ ...base, days: workdays("2026-12", 21) }, config());
    expect(result.divisor).toBe(21);
    expect(result.workedDays).toBe(21);
    expect(result.subtotalCents).toBe(21 * PERFECT_DAY_CENTS);
    expect(result.totalCents).toBe(84882);
    expect(result.kpiTotals.TRUCK_TYPE).toBe(21 * 476);
    expect(result.kpiTotals.APPS).toBe(21 * 142);
    expect(result.adjustments).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("ordena los días y cuenta los no trabajados como 0", () => {
    const days = [makeDay({ date: "2026-12-03" }), makeDay({ date: "2026-12-01", worked: false })];
    const result = computeMonth({ ...base, days }, config());
    expect(result.days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-03"]);
    expect(result.workedDays).toBe(1);
    expect(result.totalCents).toBe(PERFECT_DAY_CENTS);
  });

  it("divisor por días laborables reales", () => {
    const cfg = config((c) => (c.dayDivisorMode = "WORKING_DAYS"));
    const result = computeMonth({ ...base, days: [makeDay()] }, cfg);
    expect(result.divisor).toBe(23);
    expect(result.days[0]!.cells.ZONE.amountCents).toBe(434); // 100 € / 23 = 4,347… → 4,34 €
  });

  it("suma penalizaciones y avisa de valoraciones pendientes", () => {
    const days = [
      makeDay({ date: "2026-12-01", manual: { APPS: { status: "INCIDENT", incidents: 1 } } }),
      makeDay({ date: "2026-12-02", manual: {} }),
    ];
    const result = computeMonth({ ...base, days }, config());
    expect(result.penaltyCents).toBe(3000);
    expect(result.kpiTotals.APPS).toBe(-3000);
    expect(result.warnings).toContain("11 valoración(es) manual(es) pendiente(s)");
  });

  it("suelo mensual en 0 € por defecto; configurable", () => {
    const days = [
      makeDay({
        manual: { APPS: { status: "INCIDENT", incidents: 3 } },
        deliveries: null,
        truckPallets: null,
        zone: null,
        overtimeMinutes: null,
        plannedEndMinutes: null,
        transitType: null,
        loadingMinutes: null,
      }),
    ];
    const floored = computeMonth(
      { ...base, days, adjustments: [{ type: "GOLPE", date: "2026-12-01" }] },
      config(),
    );
    // Solo cuenta APPS (3 incidencias × −30 €): el resto de manuales quedan pendientes y los
    // automáticos sin datos.
    expect(floored.subtotalCents).toBe(-9000);
    expect(floored.baseCents).toBe(0);
    expect(floored.totalCents).toBe(0);
    expect(floored.warnings).toContain(
      "El subtotal era negativo: se aplica el suelo de 0 € al mes",
    );

    const negative = computeMonth(
      { ...base, days },
      config((c) => (c.monthlyFloorZero = false)),
    );
    expect(negative.totalCents).toBe(-9000);
  });

  it("aplica los ajustes y la reiteración automática después de sumar los días", () => {
    const result = computeMonth(
      {
        ...base,
        days: workdays("2026-12", 21),
        adjustments: [{ id: "g1", type: "GOLPE", date: "2026-12-10" }],
        history: [{ type: "ROTURA", date: "2026-11-02" }],
      },
      config(),
    );
    expect(result.adjustments.map((a) => [a.type, a.auto, a.afterCents])).toEqual([
      ["GOLPE", false, 63661],
      ["REITERACION", true, 31830],
    ]);
    expect(result.totalCents).toBe(31830);
  });

  it("valida el mes y los días", () => {
    expect(() => computeMonth({ ...base, month: "2026-13", days: [] }, config())).toThrow(
      RangeError,
    );
    expect(() =>
      computeMonth({ ...base, days: [makeDay({ date: "2026-11-30" })] }, config()),
    ).toThrow("no pertenece");
    expect(() => computeMonth({ ...base, days: [makeDay(), makeDay()] }, config())).toThrow(
      "duplicado",
    );
  });

  it("un mes sin días da 0 €", () => {
    expect(computeMonth({ ...base, days: [] }, config()).totalCents).toBe(0);
  });

  // Test de referencia obligatorio: el mes de ejemplo de FayFrio debe dar 27272 céntimos.
  // Pendiente del fichero de ejemplo (hoja de pagos) → tests/fixtures/. Ver docs/pendientes.md.
  it.todo("mes de ejemplo de FayFrio = 272,72 € (falta el fixture de la hoja de pagos)");
});
