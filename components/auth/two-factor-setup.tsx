"use client";

import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";

type Step =
  | { kind: "idle" }
  | { kind: "scan"; qr: string; secret: string; backupCodes: string[] }
  | { kind: "done"; backupCodes: string[] };

export function TwoFactorSetup({ enabled, canDisable }: { enabled: boolean; canDisable: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const password = String(new FormData(event.currentTarget).get("password"));
    const { data, error } = await authClient.twoFactor.enable({ password, issuer: "FayFrio KPI" });
    setPending(false);
    if (error || !data || data.method !== "totp") {
      setError(
        error?.status === 429 ? "Demasiados intentos. Espera un minuto." : "Contraseña incorrecta.",
      );
      return;
    }
    const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 });
    const secret = new URL(data.totpURI).searchParams.get("secret") ?? "";
    setStep({ kind: "scan", qr, secret, backupCodes: data.backupCodes });
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.kind !== "scan") return;
    setError(null);
    setPending(true);
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s+/g, "");
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    setPending(false);
    if (error) {
      setError("Código incorrecto. Comprueba la hora del móvil y vuelve a probar.");
      return;
    }
    setStep({ kind: "done", backupCodes: step.backupCodes });
    toast.success("Verificación en dos pasos activada");
    router.refresh();
  }

  async function disable(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const password = String(new FormData(event.currentTarget).get("password"));
    const { error } = await authClient.twoFactor.disable({ password });
    setPending(false);
    if (error) {
      setError("Contraseña incorrecta.");
      return;
    }
    toast.success("Verificación en dos pasos desactivada");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="size-5 text-primary" aria-hidden /> Verificación en dos pasos
          (TOTP)
        </CardTitle>
        <CardDescription>
          Usa una app como Google Authenticator, Microsoft Authenticator o 1Password.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {step.kind === "done" ? (
          <BackupCodes codes={step.backupCodes} />
        ) : enabled ? (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden /> Activada
            </p>
            {canDisable && (
              <form onSubmit={disable} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="disable-password">Contraseña para desactivarla</Label>
                  <Input
                    id="disable-password"
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </div>
                <Button type="submit" variant="outline" disabled={pending}>
                  Desactivar
                </Button>
              </form>
            )}
          </div>
        ) : step.kind === "idle" ? (
          <form onSubmit={start} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="password">Confirma tu contraseña</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="h-11"
              />
            </div>
            <Button type="submit" size="xl" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Empezar
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Escanea el código QR con tu app de autenticación.</li>
              <li>Introduce el código de 6 dígitos que te muestra.</li>
            </ol>
            <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start sm:gap-6">
              {/* eslint-disable-next-line @next/next/no-img-element -- QR generado en el navegador (data URL) */}
              <img
                src={step.qr}
                alt="Código QR para la app de autenticación"
                width={220}
                height={220}
                className="rounded-md border"
              />
              <div className="space-y-1 text-sm">
                <p className="text-muted-foreground">
                  ¿No puedes escanearlo? Introduce esta clave:
                </p>
                <code className="block rounded bg-muted px-2 py-1 font-mono text-xs break-all">
                  {step.secret}
                </code>
              </div>
            </div>
            <form onSubmit={verify} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="totp">Código de 6 dígitos</Label>
                <Input
                  id="totp"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="h-12 text-center font-mono text-lg tracking-widest"
                />
              </div>
              <Button type="submit" size="xl" disabled={pending}>
                {pending && <Loader2 className="animate-spin" aria-hidden />}
                Activar
              </Button>
            </form>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
        <CheckCircle2 className="size-4" aria-hidden /> Activada
      </p>
      <Alert>
        <AlertDescription>
          Guarda estos códigos de recuperación en un lugar seguro. Cada uno sirve una sola vez si
          pierdes el móvil. No se volverán a mostrar.
        </AlertDescription>
      </Alert>
      <ul className="grid grid-cols-2 gap-1 rounded-md bg-muted p-3 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <Button
        variant="outline"
        onClick={() =>
          navigator.clipboard.writeText(codes.join("\n")).then(() => toast.success("Copiados"))
        }
      >
        Copiar códigos
      </Button>
    </div>
  );
}
