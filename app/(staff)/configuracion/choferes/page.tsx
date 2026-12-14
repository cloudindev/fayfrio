import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { DriversManager } from "@/components/config/drivers-manager";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { listDrivers, listTrucks } from "@/lib/server/catalog";

export const metadata: Metadata = { title: "Choferes" };

export default async function DriversConfigPage() {
  const user = await requirePagePermission({ driver: ["read"] });
  const [drivers, trucks] = await Promise.all([listDrivers(), listTrucks()]);
  return (
    <>
      <PageHeader
        title="Choferes"
        description="Datos, valores por defecto y mapeo con OptimoRoute y Sesame."
      />
      <DriversManager
        canEdit={can(user, { driver: ["update"] })}
        trucks={trucks
          .filter((t) => t.active)
          .map((t) => ({ id: t.id, plate: t.plate, pallets: t.pallets }))}
        drivers={drivers.map((d) => ({
          id: d.id,
          name: d.name,
          dni: d.dni,
          active: d.active,
          optimorouteDriverId: d.optimorouteDriverId,
          sesameEmployeeId: d.sesameEmployeeId,
          defaultZone: d.defaultZone,
          defaultTransit: d.defaultTransit,
          defaultTruckId: d.defaultTruckId,
          truckPlate: d.defaultTruck?.plate ?? null,
          userEmail: d.user?.email ?? null,
        }))}
      />
    </>
  );
}
