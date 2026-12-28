import { AlertTriangle, ChevronRight, Lock, PlugZap, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DateNav } from "@/components/app/date-nav";
import { DAY_STATUS, DayStatusBadge } from "@/components/app/day-status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { SyncNowButton } from "@/components/sync/sync-now-button";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { upperFirst } from "@/lib/format";
import { requirePagePermission } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { dayLabel, todayInMadrid } from "@/lib/dates";
import { isValidIsoDate } from "@/lib/kpi-engine/calendar";
import { type DriverDayStatus, getDayOverview } from "@/lib/server/today";

export const metadata: Metadata = { title: "Hoy" };

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string }>;
}) {
  const user = await requirePagePermission({ dailyRecord: ["read"] });
  const today = todayInMadrid();
  const { fecha } = await searchParams;
  const date = fecha && isValidIsoDate(fecha) && fecha <= today ? fecha : today;
  const { rows, closed, hasConfig } = await getDayOverview(date);

  const counts = rows.reduce<Record<DriverDayStatus, number>>(
    (acc, r) => ({ ...acc, [r.status]: acc[r.status] + 1 }),
    { COMPLETE: 0, SELF_REPORTED: 0, TO_REVIEW: 0, INCIDENTS: 0, NO_SYNC: 0, NOT_WORKED: 0 },
  );
  const unmapped = rows.filter((r) => r.unmapped.length > 0);

  return (
    <>
      <PageHeader
        title="Panel del día"
        description={upperFirst(dayLabel(date))}
        actions={
          <>
            {can(user, { sync: ["run"] }) && !closed && <SyncNowButton date={date} />}
            <DateNav date={date} max={today} />
          </>
        }
      />

      <div className="space-y-3">
        {closed && (
          <Alert>
            <Lock aria-hidden />
            <AlertTitle>Mes cerrado</AlertTitle>
            <AlertDescription>Los partes de este mes ya no se pueden modificar.</AlertDescription>
          </Alert>
        )}
        {!hasConfig && (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden />
            <AlertTitle>Falta la configuración de importes</AlertTitle>
            <AlertDescription>
              {can(user, { config: ["update"] }) ? (
                <Link href="/configuracion" className="underline">
                  Crea una versión de la configuración
                </Link>
              ) : (
                "Un administrador debe crear la configuración de importes."
              )}
            </AlertDescription>
          </Alert>
        )}
        {unmapped.length > 0 && (
          <Alert>
            <PlugZap aria-hidden />
            <AlertTitle>Choferes sin mapear con OptimoRoute o Sesame</AlertTitle>
            <AlertDescription>
              {unmapped.map((r) => `${r.driverName} (${r.unmapped.join(" y ")})`).join(" · ")}. Sus
              datos automáticos no se sincronizarán hasta mapearlos en Configuración → Choferes.
            </AlertDescription>
          </Alert>
        )}
      </div>

      <ul className="my-4 flex flex-wrap gap-2" aria-label="Resumen">
        {(Object.keys(DAY_STATUS) as DriverDayStatus[]).map((s) => (
          <li
            key={s}
            className="flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-sm"
          >
            <span className="text-lg font-semibold tabular-nums">{counts[s]}</span>
            <span className="text-muted-foreground">{DAY_STATUS[s].label}</span>
          </li>
        ))}
      </ul>

      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay choferes activos"
          description="Da de alta a los choferes en Configuración → Choferes."
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-background">
          {rows.map((r) => (
            <li key={r.driverId}>
              <Link
                href={`/partes/${r.driverId}/${date}`}
                className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.driverName}</span>
                    <DayStatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[
                      r.selfReported &&
                        r.status !== "SELF_REPORTED" &&
                        "Rellenado por el chofer, sin revisar",
                      r.truckPlate && `Camión ${r.truckPlate}`,
                      r.deliveries !== null && `${r.deliveries} entregas`,
                      r.incidents > 0 && `${r.incidents} incidencia(s)`,
                      r.status !== "NO_SYNC" &&
                        r.status !== "NOT_WORKED" &&
                        r.pendingManual > 0 &&
                        `${r.pendingManual} KPI sin valorar`,
                      r.manuallyOverridden > 0 && `${r.manuallyOverridden} dato(s) corregido(s)`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Sin parte todavía"}
                  </p>
                </div>
                {r.totalCents !== null && (
                  <Money cents={r.totalCents} signed className="text-sm font-medium" />
                )}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button asChild variant="outline">
            <Link href="/liquidaciones">Ver liquidaciones del mes</Link>
          </Button>
        </div>
      )}
    </>
  );
}
