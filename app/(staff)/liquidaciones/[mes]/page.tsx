import { AlertTriangle, FileSpreadsheet, FileText, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { MonthNav } from "@/components/month/month-nav";
import { CloseMonthButton, ReopenMonthButton } from "@/components/settlements/period-actions";
import { SettlementsTable } from "@/components/settlements/settlements-table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { currentMonth, isValidMonth, monthLabel } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { getMonthSummary } from "@/lib/server/months";
import { getPeriod } from "@/lib/server/periods";

export const metadata: Metadata = { title: "Liquidación del mes" };

export default async function SettlementMonthPage({
  params,
}: {
  params: Promise<{ mes: string }>;
}) {
  const user = await requirePagePermission({ settlement: ["read"] });
  const { mes } = await params;
  const now = currentMonth();
  if (!isValidMonth(mes) || mes > now) notFound();

  let summary: Awaited<ReturnType<typeof getMonthSummary>> | null = null;
  let error: string | null = null;
  try {
    summary = await getMonthSummary(mes);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    error = e.message;
  }
  const period = await getPeriod(mes);
  const closed = period?.status === "CLOSED";
  const total = summary?.rows.reduce((acc, r) => acc + r.totalCents, 0) ?? 0;
  const canExport = closed && can(user, { settlement: ["export"] });

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span>Liquidación de {monthLabel(mes)}</span>
            {closed && (
              <Badge variant="secondary">
                <Lock aria-hidden /> Cerrado
              </Badge>
            )}
          </span>
        }
        description={
          closed && period?.closedAt
            ? `Cerrado el ${formatDateTime(period.closedAt)}. Los importes están congelados.`
            : "Importes provisionales: cambian con cada parte y ajuste hasta que se cierre el mes."
        }
        actions={<MonthNav month={mes} max={now} base="/liquidaciones" />}
      />

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertTriangle aria-hidden />
          <AlertTitle>No se puede calcular el mes</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!closed && period?.reopenReason && (
        <Alert className="mb-4">
          <AlertTriangle aria-hidden />
          <AlertTitle>Mes reabierto</AlertTitle>
          <AlertDescription>Motivo: {period.reopenReason}</AlertDescription>
        </Alert>
      )}

      {summary && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <span className="text-muted-foreground">
                Total {closed ? "liquidado" : "provisional"}:{" "}
              </span>
              <Money cents={total} className="text-lg font-semibold" />
            </p>
            <div className="flex flex-wrap gap-2">
              {canExport && (
                <>
                  <Button asChild variant="outline">
                    <a href={`/api/export/${mes}/xlsx`} download>
                      <FileSpreadsheet aria-hidden /> Excel
                    </a>
                  </Button>
                  <Button asChild variant="outline">
                    <a href={`/api/export/${mes}/pdf`} download>
                      <FileText aria-hidden /> PDF
                    </a>
                  </Button>
                </>
              )}
              {!closed && can(user, { settlement: ["close"] }) && !error && (
                <CloseMonthButton
                  month={mes}
                  label={monthLabel(mes)}
                  isCurrent={mes === now}
                  drivers={summary.rows.length}
                />
              )}
              {closed && can(user, { settlement: ["reopen"] }) && (
                <ReopenMonthButton month={mes} label={monthLabel(mes)} />
              )}
            </div>
          </div>
          {!closed && can(user, { settlement: ["export"] }) && (
            <p className="mb-3 text-xs text-muted-foreground">
              La exportación a Excel y PDF se habilita al cerrar el mes.
            </p>
          )}
          <SettlementsTable rows={summary.rows} month={mes} />
        </>
      )}
    </>
  );
}
