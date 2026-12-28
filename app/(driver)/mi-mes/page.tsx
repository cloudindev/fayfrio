import {
  AlertTriangle,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ClipboardPen,
  Lock,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { MonthSummary } from "@/components/month/month-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { currentMonth, dayLabel, isValidMonth, monthLabel, todayInMadrid } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { upperFirst } from "@/lib/format";
import { addMonths } from "@/lib/kpi-engine/calendar";
import { KPI_LABELS } from "@/lib/kpi-engine/config";
import { KPI_KEYS } from "@/lib/kpi-engine/types";
import { getDriverMonth } from "@/lib/server/months";
import { getFeatureFlags } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Mi mes" };

/** Meses hacia atrás que puede consultar el chofer. */
const HISTORY = 12;

export default async function MyMonthPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const user = await requireUser();
  const { driverPortalEnabled, driverSelfReportEnabled } = await getFeatureFlags();
  if (!driverPortalEnabled) {
    return (
      <EmptyState
        icon={CalendarOff}
        title="Todavía no disponible"
        description="FayFrio aún no ha activado la consulta del bonus para choferes."
      />
    );
  }
  if (!user.driverId) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Cuenta sin chofer vinculado"
        description="Pide a la oficina que vincule tu usuario con tu ficha de chofer."
      />
    );
  }

  const now = currentMonth();
  const { mes } = await searchParams;
  const month =
    mes && isValidMonth(mes) && mes <= now && mes >= addMonths(now, -HISTORY) ? mes : now;

  // El chofer SIEMPRE se toma de la sesión, nunca de la URL.
  let data: Awaited<ReturnType<typeof getDriverMonth>> | null = null;
  let error: string | null = null;
  try {
    data = await getDriverMonth(user.driverId, month);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    error = "No se puede calcular este mes todavía.";
  }

  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  const canSelfReport = driverSelfReportEnabled;
  return (
    <>
      {canSelfReport && (
        <Button asChild size="xl" className="mb-4 w-full sm:w-auto">
          <Link href={`/mi-mes/parte/${todayInMadrid()}`}>
            <ClipboardPen aria-hidden /> Rellenar mi parte de hoy
          </Link>
        </Button>
      )}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{upperFirst(monthLabel(month))}</h1>
          <p className="text-sm text-muted-foreground">{data?.driverName ?? user.name}</p>
        </div>
        <div className="flex gap-1">
          {prev >= addMonths(now, -HISTORY) && (
            <Button asChild variant="outline" size="icon-lg" aria-label="Mes anterior">
              <Link href={`?mes=${prev}`}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
          )}
          {next <= now && (
            <Button asChild variant="outline" size="icon-lg" aria-label="Mes siguiente">
              <Link href={`?mes=${next}`}>
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {error || !data ? (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertTitle>Sin datos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border bg-background p-4">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {data.closed ? (
                <>
                  <Lock className="size-4" aria-hidden /> Liquidación cerrada
                </>
              ) : (
                "Importe provisional (puede cambiar hasta el cierre del mes)"
              )}
            </p>
            <Money
              cents={data.breakdown.totalCents}
              className="mt-1 block text-3xl font-semibold"
            />
          </div>
          <MonthSummary breakdown={data.breakdown} />
          <section aria-labelledby="dias">
            <h2 id="dias" className="mb-2 font-medium">
              Día a día
            </h2>
            {data.breakdown.days.filter((d) => d.worked).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no hay días registrados este mes.</p>
            ) : (
              <ul className="divide-y rounded-xl border bg-background">
                {data.breakdown.days
                  .filter((d) => d.worked)
                  .slice()
                  .reverse()
                  .map((d) => {
                    const issues = KPI_KEYS.filter((k) =>
                      ["PENALTY", "NOT_MET", "PENDING"].includes(d.cells[k].status),
                    );
                    return (
                      <li key={d.date} className="px-4 py-3">
                        <details>
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                            <span className="text-sm">{upperFirst(dayLabel(d.date))}</span>
                            <span className="flex items-center gap-2">
                              {issues.length > 0 && (
                                <Badge variant="outline">{issues.length} aviso(s)</Badge>
                              )}
                              <Money cents={d.totalCents} signed className="font-medium" />
                            </span>
                          </summary>
                          {canSelfReport && (
                            <Link
                              href={`/mi-mes/parte/${d.date}`}
                              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                            >
                              <ClipboardPen className="size-4" aria-hidden /> Ver o rellenar el
                              parte
                            </Link>
                          )}
                          <ul className="mt-2 space-y-1 text-sm">
                            {KPI_KEYS.filter((k) => d.cells[k].status !== "DISABLED").map((k) => (
                              <li key={k} className="flex justify-between gap-3">
                                <span className={issues.includes(k) ? "" : "text-muted-foreground"}>
                                  {KPI_LABELS[k]}
                                  {issues.includes(k) && (
                                    <span className="block text-xs text-muted-foreground">
                                      {d.cells[k].reason}
                                    </span>
                                  )}
                                </span>
                                <Money cents={d.cells[k].amountCents} signed className="shrink-0" />
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    );
                  })}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
