"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveFlagsAction } from "@/app/(staff)/configuracion/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Flags {
  driverPortalEnabled: boolean;
  plannedEndServiceMinutes: number;
}

export function FlagsForm({ initial, readOnly }: { initial: Flags; readOnly: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <Card className="max-w-2xl">
      <CardContent className="space-y-5">
        <div className="flex items-start gap-3">
          <Switch
            id="flag-portal"
            disabled={readOnly}
            checked={v.driverPortalEnabled}
            onCheckedChange={(c) => setV({ ...v, driverPortalEnabled: c })}
          />
          <div>
            <Label htmlFor="flag-portal">Vista «Mi mes» para choferes</Label>
            <p className="text-sm text-muted-foreground">
              Cada chofer ve su hoja del mes y su liquidación (solo lectura) desde el móvil.
              Desactivado hasta que FayFrio lo apruebe.
            </p>
          </div>
        </div>
        <div className="grid max-w-xs gap-1.5">
          <Label htmlFor="flag-service">Minutos de servicio de la última entrega</Label>
          <Input
            id="flag-service"
            type="number"
            min={0}
            max={240}
            disabled={readOnly}
            value={v.plannedEndServiceMinutes}
            onChange={(e) =>
              setV({ ...v, plannedEndServiceMinutes: Math.trunc(Number(e.target.value || 0)) })
            }
          />
          <p className="text-xs text-muted-foreground">
            OptimoRoute no da la hora de fin planificada: se estima como la hora prevista de la
            última parada más estos minutos.
          </p>
        </div>
      </CardContent>
      {!readOnly && (
        <CardFooter>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await saveFlagsAction(v);
                if (!res.ok) return void toast.error(res.error);
                toast.success(res.message ?? "Guardado");
                router.refresh();
              })
            }
          >
            Guardar
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
