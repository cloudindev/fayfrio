import { describe, expect, it } from "vitest";
import { formatCents, formatDate, parseEuros } from "@/lib/format";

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

describe("formatIsoDate / formatDateTime", () => {
  it("formatea fechas ISO sin desplazar el día", async () => {
    const { formatIsoDate } = await import("./format");
    expect(formatIsoDate("2026-03-29")).toBe("29/03/2026");
  });
  it("formatea instantes en hora de Madrid", async () => {
    const { formatDateTime } = await import("./format");
    expect(formatDateTime(new Date("2026-07-01T10:05:00Z"))).toBe("01/07/2026, 12:05");
  });
});

describe("parseEuros", () => {
  it.each([
    ["30", 3000],
    ["30,5", 3050],
    ["30,50", 3050],
    ["30.50", 3050],
    ["1.234,56", 123456],
    ["1.234", 123400],
    [" 0,01 € ", 1],
    ["1,19", 119],
    ["2,38", 238],
  ])("%s → %d", (text, cents) => {
    expect(parseEuros(text)).toBe(cents);
  });
  it.each(["", "abc", "-5", "1,234", "1,2,3", "12.3456"])("rechaza %j", (text) => {
    expect(parseEuros(text)).toBeNull();
  });
});
