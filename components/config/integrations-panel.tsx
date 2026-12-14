"use client";

import { PlugZap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  listSesameEmployeesAction,
  saveCredentialAction,
  testConnectionAction,
} from "@/app/(staff)/configuracion/integraciones/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SesameEmployee } from "@/lib/integrations/types";

type Provider = "OPTIMOROUTE" | "SESAME";
interface Status {
  provider: Provider;
  source: "db" | "env" | "none";
  masked: string | null;
  updatedAt: string | null;
}

const INFO: Record<Provider, { title: string; help: string; field: string }> = {
  OPTIMOROUTE: {
    title: "OptimoRoute",
    help: "Rutas, entregas, pendientes, camión y horas de fin. Clave en OptimoRoute → Administration → Settings → WS API.",
    field: "Clave de API",
  },
  SESAME: {
    title: "Sesame HR",
    help: "Fichajes: horas trabajadas y horas extra. Token en Sesame → Configuración → Integraciones → API.",
    field: "Token de API",
  },
};

export function IntegrationsPanel({
  statuses,
  mode,
  canEdit,
}: {
  statuses: Status[];
  mode: "mock" | "live";
  canEdit: boolean;
}) {
  return (
    <div className="space-y-4">
      {mode === "mock" && (
        <Alert>
          <PlugZap aria-hidden />
          <AlertTitle>Modo simulado</AlertTitle>
          <AlertDescription>
            INTEGRATIONS_MODE=mock: la sincronización genera datos de prueba. Pon
            INTEGRATIONS_MODE=live en Vercel cuando las claves estén guardadas.
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {statuses.map((s) => (
          <ProviderCard key={s.provider} status={s} canEdit={canEdit} mode={mode} />
        ))}
      </div>
      {canEdit && mode === "live" && <SesameEmployees />}
    </div>
  );
}

function ProviderCard({
  status,
  canEdit,
  mode,
}: {
  status: Status;
  canEdit: boolean;
  mode: "mock" | "live";
}) {
  const router = useRouter();
  const info = INFO[status.provider];
  const [secret, setSecret] = useState("");
  const [pending, start] = useTransition();
  const call = (
    fn: () => Promise<{ ok: boolean; error?: string; message?: string }>,
    after?: () => void,
  ) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Hecho");
      after?.();
      router.refresh();
    });
  const id = `secret-${status.provider}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {info.title}
          {status.source === "db" && <Badge>Clave guardada</Badge>}
          {status.source === "env" && <Badge variant="secondary">Variable de entorno</Badge>}
          {status.source === "none" && <Badge variant="outline">Sin clave</Badge>}
        </CardTitle>
        <CardDescription>{info.help}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {status.masked && <p className="font-mono text-sm">{status.masked}</p>}
        {canEdit && (
          <div className="grid gap-1.5">
            <Label htmlFor={id}>
              {status.source === "none" ? info.field : `Nueva ${info.field.toLowerCase()}`}
            </Label>
            <Input
              id={id}
              type="password"
              autoComplete="off"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </div>
        )}
      </CardContent>
      {canEdit && (
        <CardFooter className="flex flex-wrap gap-2">
          <Button
            disabled={pending || secret.trim().length < 8}
            onClick={() =>
              call(
                () => saveCredentialAction({ provider: status.provider, secret }),
                () => setSecret(""),
              )
            }
          >
            Guardar clave
          </Button>
          <Button
            variant="outline"
            disabled={pending || (status.source === "none" && mode === "live")}
            onClick={() => call(() => testConnectionAction(status.provider))}
          >
            Probar conexión
          </Button>
          {status.source === "db" && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() =>
                call(() => saveCredentialAction({ provider: status.provider, secret: null }))
              }
            >
              Borrar clave guardada
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}

function SesameEmployees() {
  const [rows, setRows] = useState<SesameEmployee[] | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Empleados de Sesame</CardTitle>
        <CardDescription>
          Copia el ID de cada chofer en Configuración → Choferes para mapearlo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows === null ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await listSesameEmployeesAction();
                if (!res.ok) return void toast.error(res.error);
                setRows(res.data);
              })
            }
          >
            {pending ? "Cargando…" : "Ver empleados"}
          </Button>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>ID</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{e.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {e.email ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs select-all">{e.id}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
