import { AlertTriangle, History, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { AdjustmentsPanel } from "@/components/month/adjustments-panel";
import { MonthGrid } from "@/components/month/month-grid";
import { MonthNav } from "@/components/month/month-nav";
import { MonthSummary } from "@/components/month/month-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/auth/permissions";
import { upperFirst } from "@/lib/format";
import { requirePagePermission } from "@/lib/auth/session";
import { currentMonth, isValidMonth, monthLabel, todayInMadrid } from "@/lib/dates";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { getDriverMonth } from "@/lib/server/months";

export const metadata: Metadata = { title: "Hoja mensual" };

export default async function DriverMonthPage({
  params,
}: {
  params: Promise<{ id: string; mes: string }>;
}) {
  const user = await requirePagePermission({ monthlySheet: ["read"] });
  const { id, mes } = await params;
  if (!isValidMonth(mes) || mes > currentMonth()) notFound();
  const driver = await db().driver.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!driver) notFound();

  let data: Awaited<ReturnType<typeof getDriverMonth>> | null = null;
  let error: string | null = null;
  try {
    data = await getDriverMonth(id, mes);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    error = e.message;
  }
  const maxInfraction = data
    ? await getConfigForMonth(mes)
        .then((c) => c.values.adjustmentPercents.INFRACCION_LEVE_MAX)
        .catch(() => 50)
    : 50;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {driver.name}
            {data?.closed && (
              <Badge variant="secondary">
                <Lock aria-hidden /> Mes cerrado
              </Badge>
            )}
          </span>
        }
        description={upperFirst(monthLabel(mes))}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/choferes/${id}/incidencias`}>
                <History aria-hidden /> Incidencias
              </Link>
            </Button>
            <MonthNav month={mes} max={currentMonth()} base={`/choferes/${id}`} />
          </>
        }
      />
      {error || !data ? (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>No se puede calcular el mes</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-5">
          <div className="flex items-baseline justify-between gap-3 lg:hidden">
            <span className="text-sm text-muted-foreground">Total del mes</span>
            <Money cents={data.breakdown.totalCents} className="text-2xl font-semibold" />
          </div>
          <MonthGrid breakdown={data.breakdown} driverId={id} />
          <p className="text-xs text-muted-foreground">
            Pulsa un día para abrir su parte. «?» = KPI sin valorar · «—» = sin dato · gris = no
            trabajado. Pasa el ratón o enfoca una celda para ver el motivo.
          </p>
          <div className="grid gap-5 lg:grid-cols-2">
            <MonthSummary breakdown={data.breakdown} />
            <AdjustmentsPanel
              driverId={id}
              month={mes}
              today={todayInMadrid()}
              rows={data.adjustmentRows}
              canEdit={!data.closed && can(user, { adjustment: ["create"] })}
              canDelete={!data.closed && can(user, { adjustment: ["delete"] })}
              canSettle={can(user, { adjustment: ["update"] })}
              maxInfraction={maxInfraction}
            />
          </div>
        </div>
      )}
    </>
  );
}
