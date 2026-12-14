import { describe, expect, it } from "vitest";
import { formatCents, formatDate } from "@/lib/format";

describe("formatCents", () => {
  it.each([
    [0, "0,00 €"],
    [142, "1,42 €"],
    [27272, "272,72 €"],
    [123456, "1.234,56 €"],
    [100000000, "1.000.000,00 €"],
    [-119, "-1,19 €"],
  ])("%i céntimos → %s", (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });

  it("rechaza importes no enteros", () => {
    expect(() => formatCents(1.5)).toThrow(TypeError);
  });
});

describe("formatDate", () => {
  it("usa la zona Europe/Madrid (23:30 UTC del 31/12 ya es 1/1 en Madrid)", () => {
    expect(formatDate(new Date("2026-12-31T23:30:00Z"))).toBe("01/01/2027");
  });
});
