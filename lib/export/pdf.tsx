import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatCents, formatDateTime, upperFirst } from "@/lib/format";
import { LOGO_PNG_DATA_URI, LOGO_SIZE } from "@/lib/export/logo";
import type { SettlementExport } from "@/lib/export/types";
import { KPI_LABELS } from "@/lib/kpi-engine/config";
import { monthDates } from "@/lib/kpi-engine/calendar";
import { KPI_KEYS, type MonthBreakdown } from "@/lib/kpi-engine/types";

/** Las fuentes estándar del PDF (WinAnsi) no tienen ′ → ≥ −: los sustituimos. */
export function pdfText(text: string): string {
  return text
    .replace(/′/g, "'")
    .replace(/→/g, "->")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/−/g, "-")
    .replace(/×/g, "x");
}
const num = (cents: number) => pdfText(formatCents(cents).replace(" €", ""));

const BRAND = "#286e9c";
const s = StyleSheet.create({
  page: { padding: 24, fontSize: 7, fontFamily: "Helvetica", color: "#1f2937" },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  title: { fontSize: 13, fontFamily: "Helvetica-Bold" },
  sub: { fontSize: 8, color: "#616366", marginTop: 2 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb" },
  hrow: {
    flexDirection: "row",
    backgroundColor: BRAND,
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
  },
  kpi: { width: 96, paddingVertical: 2.5, paddingHorizontal: 3 },
  cell: { flex: 1, paddingVertical: 2.5, textAlign: "right", paddingRight: 1.5 },
  tot: {
    width: 44,
    paddingVertical: 2.5,
    textAlign: "right",
    paddingRight: 3,
    fontFamily: "Helvetica-Bold",
  },
  neg: { color: "#b91c1c" },
  off: { backgroundColor: "#f3f4f6" },
  bold: { fontFamily: "Helvetica-Bold" },
  summary: { marginTop: 12, width: 300, alignSelf: "flex-end", fontSize: 8.5 },
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#1f2937",
    marginTop: 4,
    paddingTop: 4,
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
  },
  foot: {
    position: "absolute",
    bottom: 14,
    left: 24,
    right: 24,
    fontSize: 6.5,
    color: "#9ca3af",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

function Grid({ b }: { b: MonthBreakdown }) {
  const dates = monthDates(b.month);
  const byDate = new Map(b.days.map((d) => [d.date, d]));
  return (
    <View>
      <View style={s.hrow}>
        <Text style={s.kpi}>KPI</Text>
        {dates.map((d) => (
          <Text key={d} style={s.cell}>
            {Number(d.slice(8))}
          </Text>
        ))}
        <Text style={s.tot}>Total</Text>
      </View>
      {KPI_KEYS.map((kpi) => (
        <View key={kpi} style={s.row} wrap={false}>
          <Text style={s.kpi}>{pdfText(KPI_LABELS[kpi])}</Text>
          {dates.map((d) => {
            const day = byDate.get(d);
            if (!day || !day.worked) return <Text key={d} style={[s.cell, s.off]} />;
            const c = day.cells[kpi];
            const text =
              c.status === "PENDING" ? "?" : c.status === "NO_DATA" ? "-" : num(c.amountCents);
            return (
              <Text key={d} style={c.amountCents < 0 ? [s.cell, s.neg] : s.cell}>
                {text}
              </Text>
            );
          })}
          <Text style={s.tot}>{num(b.kpiTotals[kpi])}</Text>
        </View>
      ))}
      <View style={[s.row, s.bold]}>
        <Text style={s.kpi}>Total día</Text>
        {dates.map((d) => {
          const day = byDate.get(d);
          return (
            <Text key={d} style={day && day.totalCents < 0 ? [s.cell, s.neg] : s.cell}>
              {day?.worked ? num(day.totalCents) : ""}
            </Text>
          );
        })}
        <Text style={s.tot}>{num(b.subtotalCents)}</Text>
      </View>
    </View>
  );
}

function SettlementDocument({ data }: { data: SettlementExport }) {
  const label = upperFirst(data.monthLabel);
  return (
    <Document
      title={`Liquidación ${label}`}
      author="FayFrio"
      creator="FayFrio · Indicadores de calidad"
    >
      {data.drivers.map((d) => {
        const b = d.breakdown;
        return (
          <Page key={d.driverId} size="A4" orientation="landscape" style={s.page}>
            <View style={s.head}>
              <View>
                <Text style={s.title}>{pdfText(d.driverName)}</Text>
                <Text style={s.sub}>
                  Indicadores de calidad · {label} · {b.workedDays} días trabajados
                </Text>
              </View>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt */}
              <Image
                src={LOGO_PNG_DATA_URI}
                style={{ width: 110, height: (110 * LOGO_SIZE.height) / LOGO_SIZE.width }}
              />
            </View>
            <Grid b={b} />
            <View style={s.summary}>
              <View style={s.line}>
                <Text>KPIs cumplidos</Text>
                <Text>{pdfText(formatCents(b.earnedCents))}</Text>
              </View>
              <View style={s.line}>
                <Text>Penalizaciones</Text>
                <Text>{pdfText(formatCents(-b.penaltyCents))}</Text>
              </View>
              <View style={s.line}>
                <Text style={s.bold}>Subtotal</Text>
                <Text style={s.bold}>{pdfText(formatCents(b.subtotalCents))}</Text>
              </View>
              {b.baseCents !== b.subtotalCents && (
                <View style={s.line}>
                  <Text>Suelo mensual</Text>
                  <Text>{pdfText(formatCents(b.baseCents))}</Text>
                </View>
              )}
              {b.adjustments.map((a, i) => (
                <View key={i} style={s.line}>
                  <Text style={{ maxWidth: 200 }}>{pdfText(a.reason)}</Text>
                  <Text>
                    {pdfText(`${formatCents(a.beforeCents)} -> ${formatCents(a.afterCents)}`)}
                  </Text>
                </View>
              ))}
              <View style={s.total}>
                <Text>Total a abonar</Text>
                <Text>{pdfText(formatCents(b.totalCents))}</Text>
              </View>
              {b.warnings.map((w) => (
                <Text key={w} style={{ fontSize: 6.5, color: "#8a6d00", marginTop: 3 }}>
                  {pdfText(w)}
                </Text>
              ))}
            </View>
            <View style={s.foot} fixed>
              <Text>
                {data.closedAt ? `Mes cerrado el ${formatDateTime(data.closedAt)}` : "Provisional"}
              </Text>
              <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
            </View>
          </Page>
        );
      })}
    </Document>
  );
}

/** PDF de la liquidación: una página por chofer con el logo de FayFrio. */
export async function buildSettlementPdf(data: SettlementExport): Promise<Buffer> {
  return renderToBuffer(<SettlementDocument data={data} />);
}
