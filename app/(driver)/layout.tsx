import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireUser } from "@/lib/auth/session";

/** Vista del chofer: solo su propio mes, en el móvil. */
export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role !== "DRIVER") redirect("/hoy");
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Link href="/mi-mes" aria-label="Mi mes">
            <Image
              src="/brand/fayfrio-logo.png"
              alt="FayFrio"
              width={315}
              height={117}
              className="h-8 w-auto"
              priority
            />
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/cuenta/seguridad" className="rounded-md px-2 py-1.5 hover:bg-muted">
              Mi cuenta
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main id="contenido" className="mx-auto max-w-3xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
