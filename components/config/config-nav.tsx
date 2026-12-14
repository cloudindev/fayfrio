"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/configuracion", label: "Importes" },
  { href: "/configuracion/choferes", label: "Choferes" },
  { href: "/configuracion/camiones", label: "Camiones" },
  { href: "/configuracion/usuarios", label: "Usuarios" },
  { href: "/configuracion/integraciones", label: "Integraciones" },
  { href: "/configuracion/opciones", label: "Opciones" },
];

export function ConfigNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones de configuración" className="-mx-1 mb-5 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {ITEMS.map((it) => {
          const active = pathname === it.href;
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-lg px-3 text-sm whitespace-nowrap",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
