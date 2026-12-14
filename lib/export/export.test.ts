import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildSettlementPdf, pdfText } from "@/lib/export/pdf";
import type { SettlementExport } from "@/lib/export/types";
import { buildSettlementWorkbook, sheetName } from "@/lib/export/xlsx";
import { computeMonth } from "@/lib/kpi-engine/month";
import { config, makeDay, PERFECT_DAY_CENTS } from "@/lib/kpi-engine/__tests__/helpers";

function fixture(): SettlementExport {
  const days = ["2026-11-02", "2026-11-03", "2026-11-04"].map((date) => makeDay({ date }));
  const a = computeMonth(
    {
      month: "2026-11",
      days,
      adjustments: [{ id: "x", type: "GOLPE", date: "2026-11-03" }],
      history: [],
    },
    config(),
  );
  const b = computeMonth(
    { month: "2026-11", days: days.slice(0, 1), adjustments: [], history: [] },
    config(),
  );
  return {
    month: "2026-11",
    monthLabel: "noviembre de 2026",
    closedAt: new Date("2026-12-01T09:00:00Z"),
    generatedAt: new Date("2026-12-02T09:00:00Z"),
    drivers: [
      { driverId: "1", driverName: "Ana: García/López [A]", breakdown: a },
      { driverId: "2", driverName: "Benito Pérez", breakdown: b },
    ],
  };
}

describe("sheetName", () => {
  it("limpia caracteres no válidos, recorta a 31 y evita duplicados", () => {
    const used = new Set<string>();
    expect(sheetName("Ana: García/López [A]", used)).toBe("Ana  García López  A");
    const long = "x".repeat(40);
    const first = sheetName(long, used);
    const second = sheetName(long, used);
    expect(first.length).toBeLessThanOrEqual(31);
    expect(second.length).toBeLessThanOrEqual(31);
    expect(second).not.toBe(first);
  });
});

describe("buildSettlementWorkbook", () => {
  it("genera resumen + una hoja por chofer con los importes del motor", async () => {
    const data = fixture();
    const buf = await buildSettlementWorkbook(data);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Resumen",
      "Ana  García López  A",
      "Benito Pérez",
    ]);
    const summary = wb.getWorksheet("Resumen")!;
    expect(summary.getCell("A5").value).toBe("Ana: García/López [A]");
    expect(summary.getCell("G5").value).toBe(data.drivers[0]!.breakdown.totalCents / 100);
    expect(summary.getCell("G6").value).toBe(PERFECT_DAY_CENTS / 100);
    const total = data.drivers.reduce((s, d) => s + d.breakdown.totalCents, 0);
    expect(summary.getCell("G7").value).toBe(total / 100);
    const sheet = wb.worksheets[1]!;
    // Fila 5 = primer KPI; columna del día 2 = 3 (A = KPI, B = día 1).
    expect(typeof sheet.getRow(5).getCell(3).value).toBe("number");
    expect(sheet.getRow(5).getCell(2).value).toBeNull();
  });
});

describe("buildSettlementPdf", () => {
  it("genera un PDF con una página por chofer", async () => {
    const buf = await buildSettlementPdf(fixture());
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    const pages = buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [];
    expect(pages.length).toBe(2);
  }, 30_000);

  it("sustituye los caracteres que no existen en las fuentes estándar", () => {
    expect(pdfText("Carga en menos de 60′ → ≥ −1 × 2")).toBe("Carga en menos de 60' -> >= -1 x 2");
  });
});
