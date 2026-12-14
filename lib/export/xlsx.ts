import ExcelJS from "exceljs";
import { formatDateTime, upperFirst } from "@/lib/format";
import { KPI_LABELS } from "@/lib/kpi-engine/config";
import { monthDates } from "@/lib/kpi-engine/calendar";
import { KPI_KEYS } from "@/lib/kpi-engine/types";
import type { SettlementExport } from "@/lib/export/types";

const EUR = '#,##0.00 "€";-#,##0.00 "€"';
const BRAND = "FF286E9C";
const eur = (cents: number) => cents / 100;

/** Nombre de hoja válido en Excel (≤31, sin []:*?/\) y único. */
export function sheetName(name: string, used: Set<string>): string {
  const base =
    name
      .replace(/[[\]:*?/\\]/g, " ")
      .trim()
      .slice(0, 28) || "Chofer";
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++)
    candidate = `${base.slice(0, 27 - String(i).length)} (${i})`;
  used.add(candidate.toLowerCase());
  return candidate;
}

function header(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } };
  row.alignment = { vertical: "middle" };
}

/** Libro con una hoja resumen y una hoja por chofer (KPIs × días, ajustes y total). */
export async function buildSettlementWorkbook(data: SettlementExport): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FayFrio · Indicadores de calidad";
  wb.created = data.generatedAt;
  const used = new Set<string>(["resumen"]);

  const summary = wb.addWorksheet("Resumen", { views: [{ state: "frozen", ySplit: 4 }] });
  summary.getCell("A1").value = `Liquidación de bonus · ${upperFirst(data.monthLabel)}`;
  summary.getCell("A1").font = { bold: true, size: 14 };
  summary.getCell("A2").value = data.closedAt
    ? `Mes cerrado el ${formatDateTime(data.closedAt)}`
    : "";
  summary.columns = [
    { width: 32 },
    { width: 10 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 50 },
    { width: 16 },
  ];
  const h = summary.getRow(4);
  h.values = ["Chofer", "Días", "KPIs cumplidos", "Penalizaciones", "Subtotal", "Ajustes", "Total"];
  header(h);
  let total = 0;
  for (const d of data.drivers) {
    const b = d.breakdown;
    total += b.totalCents;
    const row = summary.addRow([
      d.driverName,
      b.workedDays,
      eur(b.earnedCents),
      eur(-b.penaltyCents),
      eur(b.subtotalCents),
      b.adjustments.map((a) => a.reason).join(" · "),
      eur(b.totalCents),
    ]);
    for (const c of [3, 4, 5, 7]) row.getCell(c).numFmt = EUR;
    row.getCell(6).alignment = { wrapText: true, vertical: "top" };
  }
  const tr = summary.addRow(["TOTAL", null, null, null, null, null, eur(total)]);
  tr.font = { bold: true };
  tr.getCell(7).numFmt = EUR;

  for (const d of data.drivers) {
    const b = d.breakdown;
    const ws = wb.addWorksheet(sheetName(d.driverName, used), {
      views: [{ state: "frozen", xSplit: 1, ySplit: 4 }],
    });
    ws.getCell("A1").value = `${d.driverName} · ${upperFirst(data.monthLabel)}`;
    ws.getCell("A1").font = { bold: true, size: 13 };
    const dates = monthDates(b.month);
    const byDate = new Map(b.days.map((x) => [x.date, x]));
    ws.getColumn(1).width = 30;
    dates.forEach((_, i) => (ws.getColumn(i + 2).width = 8));
    ws.getColumn(dates.length + 2).width = 13;
    const hr = ws.getRow(4);
    hr.values = ["KPI", ...dates.map((x) => Number(x.slice(8))), "Total"];
    header(hr);
    for (const kpi of KPI_KEYS) {
      const row = ws.addRow([
        KPI_LABELS[kpi],
        ...dates.map((x) => {
          const day = byDate.get(x);
          if (!day || !day.worked) return null;
          const cell = day.cells[kpi];
          return cell.status === "PENDING" || cell.status === "NO_DATA"
            ? null
            : eur(cell.amountCents);
        }),
        eur(b.kpiTotals[kpi]),
      ]);
      row.eachCell((c, col) => col > 1 && (c.numFmt = EUR));
      row.getCell(dates.length + 2).font = { bold: true };
    }
    const dayTotals = ws.addRow([
      "Total día",
      ...dates.map((x) => (byDate.get(x)?.worked ? eur(byDate.get(x)!.totalCents) : null)),
      eur(b.subtotalCents),
    ]);
    dayTotals.font = { bold: true };
    dayTotals.eachCell((c, col) => col > 1 && (c.numFmt = EUR));

    ws.addRow([]);
    const lines: Array<[string, number]> = [
      ["Días trabajados", b.workedDays],
      ["Subtotal", eur(b.subtotalCents)],
      ...(b.baseCents !== b.subtotalCents
        ? ([["Suelo mensual", eur(b.baseCents)]] as Array<[string, number]>)
        : []),
      ...b.adjustments.map(
        (a) =>
          [`${a.reason} (−${a.percent} %)`, eur(a.afterCents - a.beforeCents)] as [string, number],
      ),
      ["TOTAL A ABONAR", eur(b.totalCents)],
    ];
    for (const [label, value] of lines) {
      const r = ws.addRow([label, value]);
      if (label !== "Días trabajados") r.getCell(2).numFmt = EUR;
      if (label === "TOTAL A ABONAR") r.font = { bold: true };
      ws.mergeCells(r.number, 2, r.number, 4);
    }
    if (b.warnings.length) {
      ws.addRow([]);
      for (const w of b.warnings)
        ws.addRow([`Aviso: ${w}`]).font = { italic: true, color: { argb: "FF8A6D00" } };
    }
    ws.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
    };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
