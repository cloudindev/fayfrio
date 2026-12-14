import { ChevronRight, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { requirePagePermission } from "@/lib/auth/session";
import { currentMonth } from "@/lib/dates";
import { listDrivers } from "@/lib/server/catalog";

export const metadata: Metadata = { title: "Choferes" };

export default async function DriversPage() {
  await requirePagePermission({ monthlySheet: ["read"] });
  const drivers = await listDrivers();
  const month = currentMonth();
  return (
    <>
      <PageHeader
        title="Choferes"
        description="Hoja mensual de KPIs e historial de incidencias de cada chofer."
      />
      {drivers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay choferes"
          description="Un administrador debe darlos de alta en Configuración → Choferes."
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-background">
          {drivers.map((d) => (
            <li key={d.id} className="flex items-center gap-2 pr-2">
              <Link
                href={`/choferes/${d.id}/${month}`}
                className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{d.name}</span>
                    {!d.active && <Badge variant="secondary">Inactivo</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[
                      d.defaultTruck && `Camión ${d.defaultTruck.plate}`,
                      d.defaultZone === "ORIENTE"
                        ? "Oriente"
                        : d.defaultZone === "OCCIDENTE"
                          ? "Occidente"
                          : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Sin camión habitual"}
                  </p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
              <Link
                href={`/choferes/${d.id}/incidencias`}
                className="shrink-0 px-2 py-3 text-sm text-primary hover:underline"
              >
                Incidencias
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
