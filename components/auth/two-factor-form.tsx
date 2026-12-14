"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";

export function TwoFactorForm({ next }: { next: string | null }) {
  const router = useRouter();
  const [useBackup, setUseBackup] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s+/g, "");
    const { error } = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
      : await authClient.twoFactor.verifyTotp({ code, trustDevice });
    if (error) {
      setPending(false);
      setError(
        error.status === 429
          ? "Demasiados intentos. Espera un minuto."
          : "Código incorrecto o caducado.",
      );
      return;
    }
    router.replace(next ?? "/");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h1>Verificación en dos pasos</h1>
        </CardTitle>
        <CardDescription>
          {useBackup
            ? "Introduce uno de tus códigos de recuperación."
            : "Introduce el código de 6 dígitos de tu app de autenticación."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="code">{useBackup ? "Código de recuperación" : "Código"}</Label>
            <Input
              id="code"
              name="code"
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode={useBackup ? "text" : "numeric"}
              pattern={useBackup ? undefined : "[0-9 ]{6,7}"}
              className="h-12 text-center font-mono text-lg tracking-widest"
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="trust"
              checked={trustDevice}
              onCheckedChange={(v) => setTrustDevice(v === true)}
            />
            <Label htmlFor="trust" className="font-normal">
              Confiar en este dispositivo 30 días
            </Label>
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            Verificar
          </Button>
          <Button
            type="button"
            variant="link"
            className="w-full"
            onClick={() => setUseBackup((v) => !v)}
          >
            {useBackup ? "Usar la app de autenticación" : "Usar un código de recuperación"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
