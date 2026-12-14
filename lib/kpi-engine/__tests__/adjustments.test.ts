import { describe, expect, it } from "vitest";
import {
  adjustmentPercent,
  applyAdjustments,
  detectReiteration,
  isMaterialPendingActive,
  sanctionMonths,
} from "../adjustments";
import type { AdjustmentInput } from "../types";
import { config } from "./helpers";

const cfg = config();
const golpe = (date: string): AdjustmentInput => ({ type: "GOLPE", date });

describe("porcentajes", () => {
  it("salen de la configuración", () => {
    expect(adjustmentPercent(golpe("2026-12-01"), cfg)).toBe(25);
    expect(adjustmentPercent({ type: "INFRACCION_GRAVE", date: "2026-12-01" }, cfg)).toBe(100);
    expect(
      adjustmentPercent(
        { type: "GOLPE", date: "2026-12-01" },
        config((c) => (c.adjustmentPercents.GOLPE = 30)),
      ),
    ).toBe(30);
  });

  it("la infracción leve la elige el admin, con tope del 50 %", () => {
    const leve = (percent?: number): AdjustmentInput => ({
      type: "INFRACCION_LEVE",
      date: "2026-12-01",
      ...(percent === undefined ? {} : { percent }),
    });
    expect(adjustmentPercent(leve(30), cfg)).toBe(30);
    expect(adjustmentPercent(leve(80), cfg)).toBe(50);
    expect(adjustmentPercent(leve(-5), cfg)).toBe(0);
    expect(adjustmentPercent(leve(12.9), cfg)).toBe(12);
    expect(adjustmentPercent(leve(), cfg)).toBe(50);
  });
});

describe("applyAdjustments", () => {
  it("se combinan sobre el total restante y truncan", () => {
    const { applied, totalCents } = applyAdjustments(
      84882,
      [golpe("2026-12-03"), { type: "ROTURA", date: "2026-12-05" }],
      cfg,
    );
    expect(applied.map((a) => [a.beforeCents, a.afterCents])).toEqual([
      [84882, 63661],
      [63661, 47745],
    ]);
    expect(totalCents).toBe(47745);
  });

  it("se aplican en el orden fijado aunque lleguen desordenados", () => {
    const { applied } = applyAdjustments(
      10000,
      [
        { type: "MATERIAL_PENDIENTE", date: "2026-12-01" },
        { type: "INFRACCION_LEVE", date: "2026-12-01", percent: 10 },
        { type: "ROTURA", date: "2026-12-09" },
        golpe("2026-12-20"),
        golpe("2026-12-02"),
      ],
      cfg,
    );
    expect(applied.map((a) => `${a.type}@${a.beforeCents}`)).toEqual([
      "GOLPE@10000",
      "GOLPE@7500",
      "ROTURA@5625",
      "INFRACCION_LEVE@4218",
      "MATERIAL_PENDIENTE@3796",
    ]);
  });

  it("nunca baja de 0 y no aplica sobre importes ≤ 0", () => {
    const { applied, totalCents } = applyAdjustments(
      5000,
      [{ type: "INFRACCION_GRAVE", date: "2026-12-01" }, golpe("2026-12-01")],
      cfg,
    );
    expect(applied[0]).toMatchObject({ type: "GOLPE", afterCents: 3750 });
    expect(applied[1]).toMatchObject({ type: "INFRACCION_GRAVE", afterCents: 0 });
    expect(totalCents).toBe(0);

    const negative = applyAdjustments(-500, [golpe("2026-12-01")], cfg);
    expect(negative.totalCents).toBe(-500);
    expect(negative.applied[0]!.reason).toContain("no hay importe");
  });

  it("conserva id, nota y marca automática", () => {
    const { applied } = applyAdjustments(
      1000,
      [
        { id: "a1", type: "GOLPE", date: "2026-12-01", note: "Retrovisor", auto: false },
        { type: "REITERACION", date: "2026-12-01", auto: true },
      ],
      cfg,
    );
    expect(applied[0]).toMatchObject({
      id: "a1",
      auto: false,
      reason: "Golpe: −25 % (Retrovisor)",
    });
    expect(applied[1]).toMatchObject({ auto: true, percent: 50 });
    expect(applied[1]).not.toHaveProperty("id");
  });
});

describe("reiteración: 2 en menos de 3 meses", () => {
  it("detecta un golpe anterior dentro de la ventana", () => {
    const r = detectReiteration("2026-12", [golpe("2026-12-10")], [golpe("2026-10-15")], cfg);
    expect(r).toMatchObject({ type: "REITERACION", date: "2026-12-10" });
    expect(r!.note).toContain("Golpe del 2026-10-15");
  });

  it("exactamente 3 meses no es «menos de 3 meses»", () => {
    expect(
      detectReiteration("2026-12", [golpe("2026-12-10")], [golpe("2026-09-10")], cfg),
    ).toBeNull();
    expect(
      detectReiteration("2026-12", [golpe("2026-12-10")], [golpe("2026-09-11")], cfg),
    ).not.toBeNull();
  });

  it("dos en el mismo mes", () => {
    expect(
      detectReiteration(
        "2026-12",
        [golpe("2026-12-01"), { type: "ROTURA", date: "2026-12-20" }],
        [],
        cfg,
      ),
    ).not.toBeNull();
  });

  it("un solo golpe o tipos que no cuentan: sin reiteración", () => {
    expect(detectReiteration("2026-12", [golpe("2026-12-01")], [], cfg)).toBeNull();
    expect(
      detectReiteration(
        "2026-12",
        [{ type: "INFRACCION_LEVE", date: "2026-12-01" }],
        [{ type: "INFRACCION_LEVE", date: "2026-11-01" }],
        cfg,
      ),
    ).toBeNull();
    // Historial con golpe pero sin golpe este mes
    expect(
      detectReiteration("2026-12", [], [golpe("2026-11-01"), golpe("2026-11-20")], cfg),
    ).toBeNull();
  });

  it("no duplica una reiteración puesta a mano ni actúa si está desactivada", () => {
    expect(
      detectReiteration(
        "2026-12",
        [golpe("2026-12-10"), { type: "REITERACION", date: "2026-12-10" }],
        [golpe("2026-11-01")],
        cfg,
      ),
    ).toBeNull();
    const off = config((c) => (c.reiteration.auto = false));
    expect(
      detectReiteration("2026-12", [golpe("2026-12-10")], [golpe("2026-11-01")], off),
    ).toBeNull();
  });
});

describe("sanciones de varios meses", () => {
  it("suspensión y registro erróneo: 3 meses desde el de inicio", () => {
    expect(sanctionMonths("SUSPENSION", "2026-11", cfg)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(sanctionMonths("REGISTRO_ERRONEO", "2026-12", cfg)).toEqual([
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(sanctionMonths("GOLPE", "2026-12", cfg)).toEqual(["2026-12"]);
    expect(() => sanctionMonths("SUSPENSION", "2026-1", cfg)).toThrow(RangeError);
  });
});

describe("material corporativo pendiente de abonar", () => {
  const item = { date: "2026-10-05", settledAt: null as string | null };
  it("anula la bonificación desde el mes del deterioro hasta que se abona", () => {
    expect(isMaterialPendingActive(item, "2026-09")).toBe(false);
    expect(isMaterialPendingActive(item, "2026-10")).toBe(true);
    expect(isMaterialPendingActive(item, "2027-03")).toBe(true);
  });
  it("si se abona dentro de un mes, ese mes ya cobra", () => {
    const settled = { ...item, settledAt: "2026-11-20" };
    expect(isMaterialPendingActive(settled, "2026-10")).toBe(true);
    expect(isMaterialPendingActive(settled, "2026-11")).toBe(false);
  });
});
