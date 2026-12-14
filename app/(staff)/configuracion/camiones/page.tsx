import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { TrucksManager } from "@/components/config/trucks-manager";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { listTrucks } from "@/lib/server/catalog";

export const metadata: Metadata = { title: "Camiones" };

export default async function TrucksConfigPage() {
  const user = await requirePagePermission({ truck: ["read"] });
  const trucks = await listTrucks();
  return (
    <>
      <PageHeader
        title="Camiones"
        description="El nº de palés determina el importe del KPI «Tipo de camión»."
      />
      <TrucksManager
        canEdit={can(user, { truck: ["update"] })}
        trucks={trucks.map((t) => ({
          id: t.id,
          plate: t.plate,
          pallets: t.pallets,
          active: t.active,
          optimorouteVehicleId: t.optimorouteVehicleId,
        }))}
      />
    </>
  );
}
