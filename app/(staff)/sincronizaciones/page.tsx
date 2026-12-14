import { RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { SyncNowButton } from "@/components/sync/sync-now-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { dbDateToIso, previousDay, todayInMadrid } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatDateTime, formatIsoDate } from "@/lib/format";
import { integrationsMode, PROVIDER_LABELS } from "@/lib/server/integrations";

export const metadata: Metadata = { title: "Sincronizaciones" };

const STATUS: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  RUNNING: { label: "En curso", variant: "outline" },
  SUCCESS: { label: "Correcta", variant: "default" },
  PARTIAL: { label: "Con avisos", variant: "secondary" },
  ERROR: { label: "Error", variant: "destructive" },
  SKIPPED: { label: "Omitida", variant: "outline" },
};

export default async function SyncPage() {
  const user = await requirePagePermission({ sync: ["read"] });
  const runs = await db().syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 100 });
  const yesterday = previousDay(todayInMadrid());
  return (
    <>
      <PageHeader
        title="Sincronizaciones"
        description="Cada noche a las 02:00 se importan los datos del día anterior de OptimoRoute y Sesame. Las correcciones manuales nunca se sobrescriben."
        actions={can(user, { sync: ["run"] }) && <SyncNowButton date={yesterday} />}
      />
      {integrationsMode() === "mock" && (
        <Alert className="mb-4">
          <RefreshCw aria-hidden />
          <AlertTitle>Modo simulado</AlertTitle>
          <AlertDescription>
            INTEGRATIONS_MODE=mock: los datos son de prueba y no se llama a las API reales. Cambia a
            «live» cuando estén las claves.
          </AlertDescription>
        </Alert>
      )}
      {runs.length === 0 ? (
        <EmptyState
          icon={RefreshCw}
          title="Aún no hay sincronizaciones"
          description="La primera se ejecutará esta noche o pulsando «Sincronizar ahora»."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Inicio</TableHead>
                <TableHead>Día</TableHead>
                <TableHead>Origen</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Partes</TableHead>
                <TableHead>Detalle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((r) => {
                const warnings = Array.isArray(r.warnings) ? (r.warnings as string[]) : [];
                return (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="text-xs whitespace-nowrap tabular-nums">
                      {formatDateTime(r.startedAt)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatIsoDate(dbDateToIso(r.date))}
                    </TableCell>
                    <TableCell>
                      {PROVIDER_LABELS[r.source]}
                      <span className="block text-xs text-muted-foreground">
                        {r.trigger === "CRON" ? "Automática" : "Manual"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS[r.status]?.variant ?? "outline"}>
                        {STATUS[r.status]?.label ?? r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.recordsAffected}</TableCell>
                    <TableCell className="max-w-md text-xs whitespace-normal">
                      {r.error && <p className="text-destructive">{r.error}</p>}
                      {warnings.slice(0, 5).map((w) => (
                        <p key={w} className="text-muted-foreground">
                          {w}
                        </p>
                      ))}
                      {warnings.length > 5 && (
                        <p className="text-muted-foreground">… y {warnings.length - 5} más</p>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
