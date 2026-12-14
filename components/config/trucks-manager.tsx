"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveTruckAction } from "@/app/(staff)/configuracion/actions";
import { Field, FormDialog } from "@/components/config/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PALLET_SIZES } from "@/lib/kpi-engine/types";

export interface TruckRow {
  id: string;
  plate: string;
  pallets: number;
  active: boolean;
  optimorouteVehicleId: string | null;
}

export function TrucksManager({ trucks, canEdit }: { trucks: TruckRow[]; canEdit: boolean }) {
  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex justify-end">
          <TruckDialog
            trigger={
              <Button>
                <Plus aria-hidden /> Nuevo camión
              </Button>
            }
          />
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Matrícula</TableHead>
              <TableHead className="text-right">Palés</TableHead>
              <TableHead>OptimoRoute</TableHead>
              {canEdit && (
                <TableHead className="w-12">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {trucks.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  No hay camiones.
                </TableCell>
              </TableRow>
            )}
            {trucks.map((t) => (
              <TableRow key={t.id} className={t.active ? "" : "opacity-60"}>
                <TableCell className="font-medium">
                  {t.plate} {!t.active && <Badge variant="secondary">Inactivo</Badge>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{t.pallets}</TableCell>
                <TableCell>
                  {t.optimorouteVehicleId ?? <Badge variant="outline">Sin mapear</Badge>}
                </TableCell>
                {canEdit && (
                  <TableCell>
                    <TruckDialog
                      truck={t}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Editar ${t.plate}`}>
                          <Pencil aria-hidden />
                        </Button>
                      }
                    />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function TruckDialog({ truck, trigger }: { truck?: TruckRow; trigger: React.ReactNode }) {
  const router = useRouter();
  const [v, setV] = useState(
    () =>
      truck ?? {
        id: "",
        plate: "",
        pallets: 15,
        active: true,
        optimorouteVehicleId: null as string | null,
      },
  );
  return (
    <FormDialog
      trigger={trigger}
      title={truck ? `Editar ${truck.plate}` : "Nuevo camión"}
      onSubmit={async () => {
        const res = await saveTruckAction({
          id: truck?.id ?? null,
          plate: v.plate,
          pallets: v.pallets,
          active: v.active,
          optimorouteVehicleId: v.optimorouteVehicleId ?? "",
        });
        if (res.ok) router.refresh();
        return res;
      }}
    >
      {(errors) => (
        <>
          <Field id="t-plate" label="Matrícula" error={errors.plate}>
            <Input
              id="t-plate"
              value={v.plate}
              onChange={(e) => setV({ ...v, plate: e.target.value })}
              required
              autoCapitalize="characters"
            />
          </Field>
          <Field id="t-pallets" label="Nº de palés" error={errors.pallets}>
            <Select
              value={String(v.pallets)}
              onValueChange={(x) => setV({ ...v, pallets: Number(x) })}
            >
              <SelectTrigger id="t-pallets" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PALLET_SIZES.map((p) => (
                  <SelectItem key={p} value={String(p)}>
                    {p} palés
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            id="t-or"
            label="Vehículo en OptimoRoute"
            hint="Matrícula o etiqueta del vehículo en OptimoRoute."
            error={errors.optimorouteVehicleId}
          >
            <Input
              id="t-or"
              value={v.optimorouteVehicleId ?? ""}
              onChange={(e) => setV({ ...v, optimorouteVehicleId: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} /> Activo
          </label>
        </>
      )}
    </FormDialog>
  );
}
