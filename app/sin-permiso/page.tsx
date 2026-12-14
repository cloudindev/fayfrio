import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sin permiso" };

export default async function NoPermissionPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string }>;
}) {
  const { desde } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <ShieldAlert className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-xl font-semibold">No tienes permiso para ver esta página</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Si crees que es un error, habla con un administrador.
      </p>
      <Button asChild>
        <Link href={safeNextPath(desde) ?? "/"}>Volver al inicio</Link>
      </Button>
    </main>
  );
}
