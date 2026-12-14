"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveDriverAction } from "@/app/(staff)/configuracion/actions";
import { Field, FormDialog, NONE } from "@/components/config/form-dialog";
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

type Zone = "ORIENTE" | "OCCIDENTE";
type Transit = "CITY" | "INDUSTRIAL";
export interface DriverRow {
  id: string;
  name: string;
  dni: string | null;
  active: boolean;
  optimorouteDriverId: string | null;
  sesameEmployeeId: string | null;
  defaultZone: Zone | null;
  defaultTransit: Transit | null;
  defaultTruckId: string | null;
  truckPlate: string | null;
  userEmail: string | null;
}
interface TruckOption {
  id: string;
  plate: string;
  pallets: number;
}

const EMPTY: Omit<DriverRow, "id" | "truckPlate" | "userEmail"> = {
  name: "",
  dni: null,
  active: true,
  optimorouteDriverId: null,
  sesameEmployeeId: null,
  defaultZone: null,
  defaultTransit: null,
  defaultTruckId: null,
};

export function DriversManager({
  drivers,
  trucks,
  canEdit,
}: {
  drivers: DriverRow[];
  trucks: TruckOption[];
  canEdit: boolean;
}) {
  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex justify-end">
          <DriverDialog
            trucks={trucks}
            trigger={
              <Button>
                <Plus aria-hidden /> Nuevo chofer
              </Button>
            }
          />
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Camión</TableHead>
              <TableHead>Zona / tránsito</TableHead>
              <TableHead>OptimoRoute</TableHead>
              <TableHead>Sesame</TableHead>
              <TableHead>Usuario</TableHead>
              {canEdit && (
                <TableHead className="w-12">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {drivers.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  No hay choferes.
                </TableCell>
              </TableRow>
            )}
            {drivers.map((d) => (
              <TableRow key={d.id} className={d.active ? "" : "opacity-60"}>
                <TableCell className="font-medium">
                  {d.name} {!d.active && <Badge variant="secondary">Inactivo</Badge>}
                  {d.dni && <span className="block text-xs text-muted-foreground">{d.dni}</span>}
                </TableCell>
                <TableCell>{d.truckPlate ?? "—"}</TableCell>
                <TableCell>
                  {[
                    d.defaultZone === "ORIENTE"
                      ? "Oriente"
                      : d.defaultZone === "OCCIDENTE"
                        ? "Occidente"
                        : null,
                    d.defaultTransit === "CITY"
                      ? "Ciudad"
                      : d.defaultTransit === "INDUSTRIAL"
                        ? "Polígono"
                        : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </TableCell>
                <TableCell>
                  {d.optimorouteDriverId ?? <Badge variant="outline">Sin mapear</Badge>}
                </TableCell>
                <TableCell className="max-w-40 truncate">
                  {d.sesameEmployeeId ?? <Badge variant="outline">Sin mapear</Badge>}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.userEmail ?? "—"}
                </TableCell>
                {canEdit && (
                  <TableCell>
                    <DriverDialog
                      trucks={trucks}
                      driver={d}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Editar ${d.name}`}>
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

function DriverDialog({
  driver,
  trucks,
  trigger,
}: {
  driver?: DriverRow;
  trucks: TruckOption[];
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [v, setV] = useState(() => (driver ? { ...driver } : { ...EMPTY }));
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) =>
    setV((cur) => ({ ...cur, [k]: value }));
  return (
    <FormDialog
      trigger={trigger}
      title={driver ? `Editar ${driver.name}` : "Nuevo chofer"}
      description="Los valores por defecto se usan cuando OptimoRoute no indica camión, zona o tránsito."
      onSubmit={async () => {
        const res = await saveDriverAction({
          id: driver?.id ?? null,
          name: v.name,
          dni: v.dni ?? "",
          active: v.active,
          optimorouteDriverId: v.optimorouteDriverId ?? "",
          sesameEmployeeId: v.sesameEmployeeId ?? "",
          defaultZone: v.defaultZone,
          defaultTransit: v.defaultTransit,
          defaultTruckId: v.defaultTruckId,
        });
        if (res.ok) router.refresh();
        return res;
      }}
    >
      {(errors) => (
        <>
          <Field id="d-name" label="Nombre" error={errors.name}>
            <Input
              id="d-name"
              value={v.name}
              onChange={(e) => set("name", e.target.value)}
              required
            />
          </Field>
          <Field id="d-dni" label="DNI / NIE" error={errors.dni}>
            <Input id="d-dni" value={v.dni ?? ""} onChange={(e) => set("dni", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="d-truck" label="Camión habitual">
              <Select
                value={v.defaultTruckId ?? NONE}
                onValueChange={(x) => set("defaultTruckId", x === NONE ? null : x)}
              >
                <SelectTrigger id="d-truck" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Ninguno</SelectItem>
                  {trucks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.plate} ({t.pallets} palés)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="d-zone" label="Zona">
              <Select
                value={v.defaultZone ?? NONE}
                onValueChange={(x) => set("defaultZone", x === NONE ? null : (x as Zone))}
              >
                <SelectTrigger id="d-zone" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  <SelectItem value="ORIENTE">Oriente</SelectItem>
                  <SelectItem value="OCCIDENTE">Occidente</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="d-transit" label="Tránsito">
              <Select
                value={v.defaultTransit ?? NONE}
                onValueChange={(x) => set("defaultTransit", x === NONE ? null : (x as Transit))}
              >
                <SelectTrigger id="d-transit" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  <SelectItem value="CITY">Ciudad</SelectItem>
                  <SelectItem value="INDUSTRIAL">Polígono</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field
            id="d-or"
            label="ID en OptimoRoute"
            hint="Número de serie o ID externo del conductor."
            error={errors.optimorouteDriverId}
          >
            <Input
              id="d-or"
              value={v.optimorouteDriverId ?? ""}
              onChange={(e) => set("optimorouteDriverId", e.target.value)}
            />
          </Field>
          <Field
            id="d-ses"
            label="ID de empleado en Sesame"
            hint="UUID del empleado."
            error={errors.sesameEmployeeId}
          >
            <Input
              id="d-ses"
              value={v.sesameEmployeeId ?? ""}
              onChange={(e) => set("sesameEmployeeId", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={v.active} onCheckedChange={(c) => set("active", c)} /> Activo
          </label>
        </>
      )}
    </FormDialog>
  );
}
