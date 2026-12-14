"use client";

import {
  CalendarDays,
  Menu,
  ReceiptEuro,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const ICONS = {
  hoy: CalendarDays,
  choferes: Users,
  liquidaciones: ReceiptEuro,
  sincronizaciones: RefreshCw,
  configuracion: Settings,
  auditoria: ScrollText,
  seguridad: ShieldCheck,
} as const;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-muted",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function UserBox({ name, roleLabel }: { name: string; roleLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t pt-3">
      <Link href="/cuenta/seguridad" className="min-w-0 rounded-md px-1 hover:underline">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted-foreground">{roleLabel}</p>
      </Link>
      <SignOutButton compact />
    </div>
  );
}

export function AppShell({
  items,
  userName,
  roleLabel,
  children,
}: {
  items: NavItem[];
  userName: string;
  roleLabel: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-60">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:p-2"
      >
        Saltar al contenido
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-6 border-r bg-background p-4 lg:flex">
        <Link href="/hoy" aria-label="Inicio">
          <Image
            src="/brand/fayfrio-logo.png"
            alt="FayFrio"
            width={315}
            height={117}
            className="h-10 w-auto"
            priority
          />
        </Link>
        <div className="flex-1">
          <NavLinks items={items} />
        </div>
        <UserBox name={userName} roleLabel={roleLabel} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur lg:hidden">
        <Link href="/hoy" aria-label="Inicio">
          <Image
            src="/brand/fayfrio-logo.png"
            alt="FayFrio"
            width={315}
            height={117}
            className="h-8 w-auto"
            priority
          />
        </Link>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon-lg" aria-label="Abrir menú">
              <Menu className="size-5" aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="flex w-72 flex-col gap-6 p-4">
            <SheetHeader className="p-0">
              <SheetTitle>Menú</SheetTitle>
            </SheetHeader>
            <div className="flex-1">
              <NavLinks items={items} onNavigate={() => setOpen(false)} />
            </div>
            <UserBox name={userName} roleLabel={roleLabel} />
          </SheetContent>
        </Sheet>
      </header>

      <main id="contenido" className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
        {children}
      </main>
    </div>
  );
}
