import { Money } from "@/components/app/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonthBreakdown } from "@/lib/kpi-engine/types";

/** Resumen del mes: subtotal, ajustes aplicados (antes → después) y total final. */
export function MonthSummary({ breakdown }: { breakdown: MonthBreakdown }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Liquidación del mes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="space-y-1.5">
          <Row
            label={`Días trabajados`}
            value={<span className="tabular-nums">{breakdown.workedDays}</span>}
          />
          <Row label="KPIs cumplidos" value={<Money cents={breakdown.earnedCents} />} />
          <Row label="Penalizaciones" value={<Money cents={-breakdown.penaltyCents} signed />} />
          <Row
            label="Subtotal (suma de los días)"
            value={<Money cents={breakdown.subtotalCents} className="font-medium" />}
          />
          {breakdown.baseCents !== breakdown.subtotalCents && (
            <Row label="Suelo mensual (0 €)" value={<Money cents={breakdown.baseCents} />} />
          )}
        </dl>
        {breakdown.adjustments.length > 0 && (
          <div className="border-t pt-3">
            <p className="mb-1.5 font-medium">Ajustes</p>
            <ul className="space-y-1.5">
              {breakdown.adjustments.map((a, i) => (
                <li
                  key={a.id ?? `${a.type}-${i}`}
                  className="flex items-start justify-between gap-3"
                >
                  <span>
                    {a.reason}
                    {a.auto && <span className="text-muted-foreground"> · automático</span>}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    <Money cents={a.beforeCents} /> → <Money cents={a.afterCents} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center justify-between border-t pt-3 text-base">
          <span className="font-semibold">Total a abonar</span>
          <Money cents={breakdown.totalCents} className="text-xl font-semibold" />
        </div>
        {breakdown.warnings.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            {breakdown.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
