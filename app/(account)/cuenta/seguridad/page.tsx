import type { Metadata } from "next";
import Link from "next/link";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { TwoFactorSetup } from "@/components/auth/two-factor-setup";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { homePathFor, needsTwoFactorSetup } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Seguridad de la cuenta" };

export default async function SecurityPage() {
  const user = await requireUser({ allowMissing2fa: true });
  const mustSetup = needsTwoFactorSetup(user);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Seguridad de la cuenta</h1>
          <p className="text-sm text-muted-foreground">
            {user.name} · {user.email} · {ROLE_LABELS[user.role]}
          </p>
        </div>
        {!mustSetup && (
          <Button asChild variant="outline">
            <Link href={homePathFor(user)}>Volver a la app</Link>
          </Button>
        )}
      </div>
      {mustSetup && (
        <Alert>
          <AlertTitle>Activa la verificación en dos pasos</AlertTitle>
          <AlertDescription>
            Es obligatoria para los administradores. Hasta que la actives no podrás usar el resto de
            la aplicación.
          </AlertDescription>
        </Alert>
      )}
      <TwoFactorSetup enabled={user.twoFactorEnabled} canDisable={user.role !== "ADMIN"} />
      <ChangePasswordForm />
    </div>
  );
}
