import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csv", () => {
  it("escapa separadores, comillas y saltos", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('di "hola"')).toBe('"di ""hola"""');
    expect(csvCell("l1\nl2")).toBe('"l1\nl2"');
  });
  it("neutraliza fórmulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@SUM")).toBe("'@SUM");
  });
  it("convierte null, números y objetos", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
    expect(csvCell({ a: 1 })).toBe('{""a"":1}'.replace(/^/, '"').concat('"'));
  });
  it("genera documento con BOM y CRLF", () => {
    expect(toCsv(["a", "b"], [[1, 2]])).toBe("﻿a;b\r\n1;2\r\n");
  });
});
