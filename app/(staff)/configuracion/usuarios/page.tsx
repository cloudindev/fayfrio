import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { UsersManager } from "@/components/config/users-manager";
import { requirePagePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listUsers } from "@/lib/server/users";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsersPage() {
  const me = await requirePagePermission({ user: ["list"] });
  const [users, drivers] = await Promise.all([
    listUsers(),
    db().driver.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Los administradores deben activar la verificación en dos pasos. Los choferes solo ven su propio mes."
      />
      <UsersManager
        meId={me.id}
        drivers={drivers}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: (u.role ?? "DRIVER") as "ADMIN" | "TRAFFIC_MANAGER" | "DRIVER",
          active: !u.banned,
          twoFactorEnabled: !!u.twoFactorEnabled,
          driverId: u.driverId,
          driverName: u.driver?.name ?? null,
        }))}
      />
    </>
  );
}
