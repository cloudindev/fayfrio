import { describe, expect, it } from "vitest";
import { countBlocks, dailyAmount, reduceByPercent } from "../money";

describe("dailyAmount: truncado a céntimo, nunca redondeo", () => {
  it.each([
    [3000, 142], // 30 € / 21 = 1,428… → 1,42 €
    [4000, 190],
    [5000, 238], // 50 € / 21 = 2,380… → 2,38 €
    [6000, 285], // 2,857… → 2,85 € (redondeando serían 2,86)
    [7500, 357],
    [8000, 380],
    [10000, 476], // 100 € / 21 = 4,761… → 4,76 €
    [0, 0],
  ])("%i / 21 = %i", (monthly, expected) => {
    expect(dailyAmount(monthly, 21)).toBe(expected);
  });

  it("rechaza importes no enteros y divisores inválidos", () => {
    expect(() => dailyAmount(10.5, 21)).toThrow(TypeError);
    expect(() => dailyAmount(1000, 0)).toThrow(RangeError);
    expect(() => dailyAmount(1000, 2.5)).toThrow(RangeError);
  });
});

describe("reduceByPercent", () => {
  it("trunca el resultado", () => {
    expect(reduceByPercent(84882, 25)).toBe(63661); // 63.661,5 → 63.661
    expect(reduceByPercent(1000, 0)).toBe(1000);
    expect(reduceByPercent(1000, 100)).toBe(0);
    expect(reduceByPercent(999, 50)).toBe(499);
  });

  it("rechaza porcentajes fuera de 0–100 o decimales", () => {
    expect(() => reduceByPercent(1000, -1)).toThrow(RangeError);
    expect(() => reduceByPercent(1000, 101)).toThrow(RangeError);
    expect(() => reduceByPercent(1000, 12.5)).toThrow(RangeError);
    expect(() => reduceByPercent(10.1, 10)).toThrow(TypeError);
  });
});

describe("countBlocks: «por cada 15′»", () => {
  it.each([
    [0, 0],
    [1, 1],
    [15, 1],
    [16, 2],
    [30, 2],
    [31, 3],
  ])("CEIL (tramos iniciados): %i′ → %i", (min, blocks) => {
    expect(countBlocks(min, 15, 0, "CEIL")).toBe(blocks);
  });

  it("FLOOR cuenta solo tramos completos", () => {
    expect(countBlocks(14, 15, 0, "FLOOR")).toBe(0);
    expect(countBlocks(16, 15, 0, "FLOOR")).toBe(1);
    expect(countBlocks(30, 15, 0, "FLOOR")).toBe(2);
  });

  it("resta la tolerancia antes de contar", () => {
    expect(countBlocks(10, 15, 10, "CEIL")).toBe(0);
    expect(countBlocks(11, 15, 10, "CEIL")).toBe(1);
    expect(countBlocks(-5, 15, 0, "CEIL")).toBe(0);
  });
});
