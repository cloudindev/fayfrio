import { AlertTriangle, Camera, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/lib/auth/session";
import { currentMonth, todayInMadrid } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatIsoDate } from "@/lib/format";
import { getIncidentHistory } from "@/lib/server/incidents";

export const metadata: Metadata = { title: "Incidencias" };

const RANGES = [3, 6, 12] as const;

export default async function IncidentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meses?: string }>;
}) {
  await requirePagePermission({ monthlySheet: ["read"] });
  const { id } = await params;
  const { meses } = await searchParams;
  const months = RANGES.find((r) => String(r) === meses) ?? 3;
  const driver = await db().driver.findUnique({ where: { id }, select: { name: true } });
  if (!driver) notFound();
  const { items, warnings, from } = await getIncidentHistory(id, months, todayInMadrid());

  return (
    <>
      <PageHeader
        title={`Incidencias · ${driver.name}`}
        description={`Desde el ${formatIsoDate(from)}`}
        actions={
          <>
            <nav aria-label="Periodo" className="flex gap-1">
              {RANGES.map((r) => (
                <Button key={r} asChild variant={r === months ? "default" : "outline"} size="sm">
                  <Link href={`?meses=${r}`} aria-current={r === months ? "page" : undefined}>
                    {r} meses
                  </Link>
                </Button>
              ))}
            </nav>
            <Button asChild variant="outline" size="sm">
              <Link href={`/choferes/${id}/${currentMonth()}`}>Hoja mensual</Link>
            </Button>
          </>
        }
      />
      {warnings.length > 0 && (
        <Alert variant="destructive" className="mb-4">
          <AlertTriangle aria-hidden />
          <AlertTitle>Avisos de reiteración</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {items.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Sin incidencias en el periodo" />
      ) : (
        <ul className="divide-y rounded-xl border bg-background">
          {items.map((it, i) => (
            <li
              key={`${it.date}-${it.label}-${i}`}
              className="flex items-start gap-3 px-4 py-3 text-sm"
            >
              <span className="w-20 shrink-0 text-muted-foreground tabular-nums">
                {formatIsoDate(it.date)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/partes/${id}/${it.date}`} className="font-medium hover:underline">
                    {it.label}
                  </Link>
                  <Badge variant={it.kind === "ADJUSTMENT" ? "destructive" : "secondary"}>
                    {it.kind === "ADJUSTMENT"
                      ? "Ajuste"
                      : it.kind === "DELIVERIES"
                        ? "Entregas"
                        : "KPI"}
                  </Badge>
                  {it.incidents > 1 && (
                    <span className="text-xs text-muted-foreground">×{it.incidents}</span>
                  )}
                </div>
                {it.detail && <p className="mt-0.5 text-muted-foreground">{it.detail}</p>}
              </div>
              {it.photoKey && (
                <a
                  href={`/api/files/${it.photoKey}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <Camera className="size-3.5" aria-hidden /> Foto
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
