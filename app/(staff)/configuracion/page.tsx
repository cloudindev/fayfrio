import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { KpiConfigEditor } from "@/components/config/kpi-config-editor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { addMonths } from "@/lib/kpi-engine/calendar";
import { DEFAULT_KPI_CONFIG } from "@/lib/kpi-engine/config";
import { currentMonth, monthLabel } from "@/lib/dates";
import { formatDateTime, upperFirst } from "@/lib/format";
import { listConfigVersions } from "@/lib/server/kpi-config";

export const metadata: Metadata = { title: "Configuración de importes" };

export default async function ConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ version?: string }>;
}) {
  const user = await requirePagePermission({ config: ["read"] });
  const versions = await listConfigVersions();
  const { version } = await searchParams;
  const now = currentMonth();
  const vigente = versions.find((v) => v.effectiveMonth <= now) ?? null;
  const base = versions.find((v) => v.id === version) ?? vigente ?? versions[0] ?? null;

  return (
    <>
      <PageHeader
        title="Importes y reglas"
        description="Cada versión entra en vigor el día 1 de su mes. Los meses cerrados no cambian aunque edites la configuración."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_18rem]">
        <KpiConfigEditor
          key={base?.id ?? "default"}
          initial={base?.values ?? DEFAULT_KPI_CONFIG}
          initialMonth={base && base.effectiveMonth > now ? base.effectiveMonth : addMonths(now, 1)}
          minMonth={now}
          readOnly={!can(user, { config: ["update"] })}
          baseLabel={
            base
              ? `vigente desde ${monthLabel(base.effectiveMonth)}`
              : "valores por defecto de la hoja"
          }
        />
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Versiones</CardTitle>
          </CardHeader>
          <CardContent>
            {versions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Todavía no hay ninguna versión guardada.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {versions.map((v) => (
                  <li key={v.id}>
                    <a
                      href={`?version=${v.id}`}
                      className={`block rounded-lg px-2 py-1.5 hover:bg-muted ${v.id === base?.id ? "bg-muted" : ""}`}
                    >
                      <span className="font-medium">
                        {upperFirst(monthLabel(v.effectiveMonth))}
                      </span>
                      {v.id === vigente?.id && <span className="text-primary"> · vigente</span>}
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(v.createdAt)}
                        {v.note && ` · ${v.note}`}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
