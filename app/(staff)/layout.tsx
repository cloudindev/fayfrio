import { redirect } from "next/navigation";
import { AppShell, type NavItem } from "@/components/app/shell";
import { can } from "@/lib/auth/permissions";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "DRIVER") redirect("/mi-mes");

  const items: NavItem[] = [
    { href: "/hoy", label: "Hoy", icon: "hoy" },
    { href: "/choferes", label: "Choferes", icon: "choferes" },
    ...(can(user, { settlement: ["read"] })
      ? [{ href: "/liquidaciones", label: "Liquidaciones", icon: "liquidaciones" } as const]
      : []),
    ...(can(user, { sync: ["read"] })
      ? [
          {
            href: "/sincronizaciones",
            label: "Sincronizaciones",
            icon: "sincronizaciones",
          } as const,
        ]
      : []),
    ...(can(user, { config: ["read"] })
      ? [{ href: "/configuracion", label: "Configuración", icon: "configuracion" } as const]
      : []),
    ...(can(user, { audit: ["read"] })
      ? [{ href: "/auditoria", label: "Auditoría", icon: "auditoria" } as const]
      : []),
  ];
  return (
    <AppShell items={items} userName={user.name} roleLabel={ROLE_LABELS[user.role]}>
      {children}
    </AppShell>
  );
}
