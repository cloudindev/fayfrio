"use client";

import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  TableProperties,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveOwnDailyReportAction } from "@/app/(driver)/mi-mes/actions";
import { saveDailyReportAction } from "@/app/(staff)/partes/actions";
import { Money } from "@/components/app/money";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { dayLabel, hhmmToMinutes, minutesToHhmm } from "@/lib/dates";
import { formatCents, upperFirst } from "@/lib/format";
import type { KpiConfig } from "@/lib/kpi-engine/config";
import { KPI_LABELS, MANUAL_KPI_LABELS } from "@/lib/kpi-engine/config";
import { computeDay } from "@/lib/kpi-engine/day";
import { dailyAmount } from "@/lib/kpi-engine/money";
import {
  type DayInput,
  KPI_KEYS,
  MANUAL_KPI_KEYS,
  type ManualKpiKey,
  type TransitType,
  type Zone,
} from "@/lib/kpi-engine/types";
import { AUTO_FIELD_LABELS, AUTO_FIELDS, type AutoField } from "@/lib/validation/daily";

interface ManualValue {
  status: "OK" | "INCIDENT";
  incidents: number;
  note: string | null;
  photoKey: string | null;
}

export interface DailyFormValues {
  worked: boolean;
  truckId: string | null;
  deliveries: number | null;
  pendingDeliveries: number | null;
  justifiedPendingDeliveries: number | null;
  transitType: TransitType | null;
  zone: Zone | null;
  loadingMinutes: number | null;
  platformExcessMinutes: number | null;
  unloadingMinutes: number | null;
  plannedEndMinutes: number | null;
  actualEndMinutes: number | null;
  overtimeMinutes: number | null;
  notes: string | null;
  manual: Partial<Record<ManualKpiKey, ManualValue>>;
}

interface Props {
  driver: { id: string; name: string };
  date: string;
  today: string;
  initial: DailyFormValues;
  trucks: Array<{ id: string; plate: string; pallets: number }>;
  config: KpiConfig;
  divisor: number;
  synced: boolean;
  overridden: string[];
  pendingReasons: string | null;
  status: string | null;
  readOnly: boolean;
  closed: boolean;
  photosEnabled: boolean;
  /** "driver": el chofer rellena su propio parte desde «Mi mes». */
  mode?: "staff" | "driver";
  /** El último en guardar el parte fue el propio chofer (pendiente de revisar). */
  selfReported?: boolean;
  /** Motivo por el que el parte es de solo lectura (se muestra como aviso). */
  lockedNotice?: string | null;
}

function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const toInt = (value: string): number | null => {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

export function DailyReportForm(props: Props) {
  const { driver, date, initial, trucks, config, divisor, synced, readOnly } = props;
  const asDriver = props.mode === "driver";
  const dayHref = (d: string) => (asDriver ? `/mi-mes/parte/${d}` : `/partes/${driver.id}/${d}`);
  const monthHref = asDriver
    ? `/mi-mes?mes=${date.slice(0, 7)}`
    : `/choferes/${driver.id}/${date.slice(0, 7)}`;
  const router = useRouter();
  const [values, setValues] = useState<DailyFormValues>(initial);
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof DailyFormValues>(key: K, value: DailyFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const changedAuto = useMemo(
    () => AUTO_FIELDS.filter((f) => JSON.stringify(initial[f]) !== JSON.stringify(values[f])),
    [initial, values],
  );
  const needsReason = synced && changedAuto.length > 0;
  const dirty =
    JSON.stringify(initial) !== JSON.stringify(values) || (needsReason && reason.trim() !== "");

  const truckPallets = trucks.find((t) => t.id === values.truckId)?.pallets ?? null;
  const preview = useMemo(() => {
    const day: DayInput = {
      date,
      worked: values.worked,
      truckPallets,
      deliveries: values.deliveries,
      pendingDeliveries: values.pendingDeliveries,
      justifiedPendingDeliveries: values.justifiedPendingDeliveries,
      transitType: values.transitType,
      zone: values.zone,
      loadingMinutes: values.loadingMinutes,
      platformExcessMinutes: values.platformExcessMinutes,
      unloadingMinutes: values.unloadingMinutes,
      plannedEndMinutes: values.plannedEndMinutes,
      actualEndMinutes: values.actualEndMinutes,
      overtimeMinutes: values.overtimeMinutes,
      manual: Object.fromEntries(
        Object.entries(values.manual).map(([k, m]) => [
          k,
          { status: m!.status, incidents: m!.incidents },
        ]),
      ),
    };
    return computeDay(day, config, divisor);
  }, [values, truckPallets, date, config, divisor]);

  function setManual(kpi: ManualKpiKey, patch: Partial<ManualValue> | null) {
    setValues((v) => {
      const manual = { ...v.manual };
      if (patch === null) delete manual[kpi];
      else {
        const current = manual[kpi] ?? { status: "OK", incidents: 0, note: null, photoKey: null };
        manual[kpi] = { ...current, ...patch };
      }
      return { ...v, manual };
    });
  }

  function markAllOk() {
    setValues((v) => {
      const manual = { ...v.manual };
      for (const k of MANUAL_KPI_KEYS) {
        if (!manual[k]) manual[k] = { status: "OK", incidents: 0, note: null, photoKey: null };
      }
      return { ...v, manual };
    });
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (needsReason && reason.trim().length < 3) {
      setFieldErrors({ reason: "Indica el motivo de la corrección" });
      setFormError("Has cambiado datos que vienen de la sincronización: indica el motivo.");
      return;
    }
    setFieldErrors({});
    setFormError(null);
    startTransition(async () => {
      const save = asDriver ? saveOwnDailyReportAction : saveDailyReportAction;
      const result = await save({
        driverId: driver.id,
        date,
        ...Object.fromEntries(AUTO_FIELDS.map((f) => [f, values[f]])),
        notes: values.notes?.trim() || null,
        reason: needsReason ? reason.trim() : null,
        manual: Object.entries(values.manual).map(([kpi, m]) => ({
          kpi,
          status: m!.status,
          incidents: m!.status === "OK" ? 0 : m!.incidents,
          note: m!.note?.trim() || null,
          photoKey: m!.photoKey,
        })),
      });
      if (result.ok) {
        toast.success(result.message ?? "Guardado");
        setReason("");
        router.refresh();
      } else {
        setFormError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.error);
      }
    });
  }

  const auto = (field: AutoField) => ({
    overridden: props.overridden.includes(field),
    changed: synced && changedAuto.includes(field),
  });
  const evaluated = MANUAL_KPI_KEYS.filter((k) => values.manual[k]).length;

  return (
    <form onSubmit={onSubmit} className="pb-28 lg:pb-0" noValidate>
      {/* Cabecera */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{upperFirst(dayLabel(date))}</p>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{driver.name}</h1>
          <div className="mt-1 flex flex-wrap gap-2">
            {synced && (
              <Badge variant="outline" className="gap-1">
                <RefreshCw className="size-3" aria-hidden /> Datos sincronizados
              </Badge>
            )}
            {props.selfReported ? (
              <Badge variant="outline" className="gap-1 border-sky-200 bg-sky-50 text-sky-800">
                <UserCheck className="size-3" aria-hidden />
                {asDriver ? "Rellenado por ti, pendiente de revisar" : "Autoevaluado por el chofer"}
              </Badge>
            ) : (
              props.status === "REVIEWED" && <Badge className="bg-emerald-600">Revisado</Badge>
            )}
            {props.closed && (
              <Badge variant="secondary" className="gap-1">
                <Lock className="size-3" aria-hidden /> Mes cerrado
              </Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-lg" aria-label="Día anterior">
            <Link href={dayHref(shiftDate(date, -1))}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="icon-lg"
            aria-label="Día siguiente"
            aria-disabled={date >= props.today}
          >
            <Link href={date >= props.today ? "#" : dayHref(shiftDate(date, 1))}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={monthHref}>
              <TableProperties aria-hidden /> {asDriver ? "Mi mes" : "Hoja del mes"}
            </Link>
          </Button>
        </div>
      </div>

      {props.closed && (
        <Alert className="mb-4">
          <Lock aria-hidden />
          <AlertTitle>Mes cerrado</AlertTitle>
          <AlertDescription>
            Este parte forma parte de una liquidación cerrada y no se puede modificar.
          </AlertDescription>
        </Alert>
      )}
      {props.lockedNotice && !props.closed && (
        <Alert className="mb-4">
          <Lock aria-hidden />
          <AlertTitle>Parte revisado</AlertTitle>
          <AlertDescription>{props.lockedNotice}</AlertDescription>
        </Alert>
      )}
      {formError && (
        <Alert variant="destructive" className="mb-4" role="alert">
          <AlertTriangle aria-hidden />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <fieldset disabled={readOnly || pending} className="min-w-0 space-y-4">
          <Card>
            <CardContent className="flex items-center justify-between gap-4 py-4">
              <div>
                <Label htmlFor="worked" className="text-base">
                  Ha trabajado este día
                </Label>
                <p className="text-sm text-muted-foreground">
                  Si no trabaja (descanso, vacaciones, baja) el día no suma ni resta.
                </p>
              </div>
              <Switch
                id="worked"
                checked={values.worked}
                onCheckedChange={(c) => set("worked", c)}
                className="scale-125"
              />
            </CardContent>
          </Card>

          {values.worked && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Datos automáticos</CardTitle>
                  <CardDescription>
                    {synced
                      ? "Vienen de OptimoRoute y Sesame. Si corriges alguno tendrás que indicar el motivo y la sincronización ya no lo cambiará."
                      : "Todavía no hay datos sincronizados para este día: puedes rellenarlos a mano."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <Field label="Camión" {...auto("truckId")} className="sm:col-span-2">
                    <Select
                      value={values.truckId ?? "none"}
                      onValueChange={(v) => set("truckId", v === "none" ? null : v)}
                    >
                      <SelectTrigger id="truckId" className="h-11 w-full">
                        <SelectValue placeholder="Sin camión" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sin camión</SelectItem>
                        {trucks.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.plate} · {t.pallets} palés
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <NumberField
                    id="deliveries"
                    label="Nº de entregas"
                    value={values.deliveries}
                    onChange={(v) => set("deliveries", v)}
                    error={fieldErrors.deliveries}
                    {...auto("deliveries")}
                  />
                  <NumberField
                    id="pendingDeliveries"
                    label="Entregas pendientes"
                    value={values.pendingDeliveries}
                    onChange={(v) => set("pendingDeliveries", v)}
                    error={fieldErrors.pendingDeliveries}
                    {...auto("pendingDeliveries")}
                  />
                  <NumberField
                    id="justifiedPendingDeliveries"
                    label="Pendientes justificadas"
                    value={values.justifiedPendingDeliveries}
                    onChange={(v) => set("justifiedPendingDeliveries", v)}
                    error={fieldErrors.justifiedPendingDeliveries}
                    {...auto("justifiedPendingDeliveries")}
                  />
                  {props.pendingReasons && (
                    <div className="rounded-md bg-muted p-3 text-sm sm:col-span-2">
                      <p className="font-medium">Motivos en OptimoRoute</p>
                      <p className="whitespace-pre-line text-muted-foreground">
                        {props.pendingReasons}
                      </p>
                    </div>
                  )}

                  <Field label="Tránsito" {...auto("transitType")}>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      className="w-full"
                      value={values.transitType ?? ""}
                      onValueChange={(v) => set("transitType", (v || null) as TransitType | null)}
                    >
                      <ToggleGroupItem value="CITY" className="h-11 flex-1">
                        Ciudad
                      </ToggleGroupItem>
                      <ToggleGroupItem value="INDUSTRIAL" className="h-11 flex-1">
                        Polígono
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </Field>
                  <Field label="Zona" {...auto("zone")}>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      className="w-full"
                      value={values.zone ?? ""}
                      onValueChange={(v) => set("zone", (v || null) as Zone | null)}
                    >
                      <ToggleGroupItem value="ORIENTE" className="h-11 flex-1">
                        Oriente
                      </ToggleGroupItem>
                      <ToggleGroupItem value="OCCIDENTE" className="h-11 flex-1">
                        Occidente
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </Field>

                  {config.kpis.LOADING.mode === "PLATFORM_EXCESS" ? (
                    <>
                      <NumberField
                        id="loadingMinutes"
                        label="Minutos de carga"
                        value={values.loadingMinutes}
                        onChange={(v) => set("loadingMinutes", v)}
                        error={fieldErrors.loadingMinutes}
                        {...auto("loadingMinutes")}
                      />
                      <NumberField
                        id="platformExcessMinutes"
                        label="Exceso en plataforma (min)"
                        value={values.platformExcessMinutes}
                        onChange={(v) => set("platformExcessMinutes", v)}
                        error={fieldErrors.platformExcessMinutes}
                        {...auto("platformExcessMinutes")}
                      />
                    </>
                  ) : (
                    <NumberField
                      id="unloadingMinutes"
                      label="Minutos de descarga"
                      value={values.unloadingMinutes}
                      onChange={(v) => set("unloadingMinutes", v)}
                      error={fieldErrors.unloadingMinutes}
                      {...auto("unloadingMinutes")}
                    />
                  )}

                  <TimeField
                    id="plannedEndMinutes"
                    label="Fin planificado (OptimoRoute)"
                    value={values.plannedEndMinutes}
                    onChange={(v) => set("plannedEndMinutes", v)}
                    {...auto("plannedEndMinutes")}
                  />
                  <TimeField
                    id="actualEndMinutes"
                    label="Fin real (Sesame)"
                    value={values.actualEndMinutes}
                    onChange={(v) => {
                      // Si el fin real queda 12 h antes del planificado, es que pasó de la medianoche.
                      const planned = values.plannedEndMinutes;
                      set(
                        "actualEndMinutes",
                        v !== null && planned !== null && v < planned - 720 ? v + 1440 : v,
                      );
                    }}
                    nextDay={(values.actualEndMinutes ?? 0) >= 1440}
                    {...auto("actualEndMinutes")}
                  />
                  <NumberField
                    id="overtimeMinutes"
                    label="Horas extra (minutos)"
                    value={values.overtimeMinutes}
                    onChange={(v) => set("overtimeMinutes", v)}
                    error={fieldErrors.overtimeMinutes}
                    {...auto("overtimeMinutes")}
                  />

                  {needsReason && (
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="reason">Motivo de la corrección *</Label>
                      <p className="text-xs text-muted-foreground">
                        Cambias: {changedAuto.map((f) => AUTO_FIELD_LABELS[f]).join(", ")}
                      </p>
                      <Textarea
                        id="reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        aria-invalid={!!fieldErrors.reason}
                        placeholder="Ej.: el chofer fichó la salida tarde por un error de la app"
                      />
                      {fieldErrors.reason && (
                        <p className="text-sm text-destructive">{fieldErrors.reason}</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div>
                    <CardTitle className="text-base">Valoración del jefe de tráfico</CardTitle>
                    <CardDescription>
                      {evaluated} de {MANUAL_KPI_KEYS.length} valorados
                    </CardDescription>
                  </div>
                  {!readOnly && evaluated < MANUAL_KPI_KEYS.length && (
                    <Button type="button" variant="outline" onClick={markAllOk}>
                      <Check aria-hidden /> Resto OK
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  {MANUAL_KPI_KEYS.map((kpi) => (
                    <ManualKpiCard
                      key={kpi}
                      kpi={kpi}
                      value={values.manual[kpi]}
                      dailyCents={dailyAmount(config.kpis[kpi].monthlyCents, divisor)}
                      penaltyCents={config.kpis[kpi].penaltyPerIncidentCents}
                      enabled={config.kpis[kpi].enabled}
                      photosEnabled={props.photosEnabled}
                      readOnly={readOnly}
                      onChange={(patch) => setManual(kpi, patch)}
                    />
                  ))}
                </CardContent>
              </Card>
            </>
          )}

          <Card>
            <CardContent className="space-y-2 py-4">
              <Label htmlFor="notes">Observaciones del día</Label>
              <Textarea
                id="notes"
                value={values.notes ?? ""}
                onChange={(e) => set("notes", e.target.value || null)}
              />
            </CardContent>
          </Card>
        </fieldset>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Importe del día</CardTitle>
              <CardDescription>Se recalcula al momento. Divisor: {divisor} días.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-3xl font-semibold">
                <Money cents={preview.totalCents} signed />
              </p>
              <ul className="divide-y text-sm">
                {KPI_KEYS.map((k) => {
                  const c = preview.cells[k];
                  return (
                    <li
                      key={k}
                      className="flex items-start justify-between gap-3 py-1.5"
                      title={c.reason}
                    >
                      <span
                        className={cn(
                          "min-w-0",
                          c.status === "DISABLED" && "text-muted-foreground line-through",
                        )}
                      >
                        {KPI_LABELS[k]}
                        {(c.status === "PENDING" || c.status === "NO_DATA") && (
                          <span className="block text-xs text-muted-foreground">{c.reason}</span>
                        )}
                        {(c.status === "PENALTY" || c.status === "NOT_MET") && (
                          <span className="block text-xs text-destructive">{c.reason}</span>
                        )}
                      </span>
                      <Money cents={c.amountCents} signed className="shrink-0" />
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>

      {!readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0">
          <div className="mx-auto flex max-w-7xl items-center gap-3 lg:justify-end">
            <div className="flex-1 lg:hidden">
              <p className="text-xs text-muted-foreground">Importe del día</p>
              <p className="font-semibold">{formatCents(preview.totalCents)}</p>
            </div>
            <Button type="submit" size="xl" disabled={pending || !dirty} className="min-w-40">
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Guardar parte
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

function Field({
  label,
  overridden,
  changed,
  className,
  children,
}: {
  label: string;
  overridden?: boolean;
  changed?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2">
        <Label>{label}</Label>
        {overridden && (
          <Badge variant="outline" className="text-[10px]">
            corregido a mano
          </Badge>
        )}
        {changed && <Badge className="bg-amber-500 text-[10px]">modificado</Badge>}
      </div>
      {children}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  error,
  overridden,
  changed,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  error?: string | undefined;
  overridden?: boolean;
  changed?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>{label}</Label>
        {overridden && (
          <Badge variant="outline" className="text-[10px]">
            corregido a mano
          </Badge>
        )}
        {changed && <Badge className="bg-amber-500 text-[10px]">modificado</Badge>}
      </div>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        className="h-11"
        value={value ?? ""}
        onChange={(e) => onChange(toInt(e.target.value))}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function TimeField({
  id,
  label,
  value,
  onChange,
  overridden,
  changed,
  nextDay,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  overridden?: boolean;
  changed?: boolean;
  nextDay?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>{label}</Label>
        {overridden && (
          <Badge variant="outline" className="text-[10px]">
            corregido a mano
          </Badge>
        )}
        {changed && <Badge className="bg-amber-500 text-[10px]">modificado</Badge>}
        {nextDay && (
          <Badge variant="secondary" className="text-[10px]">
            día siguiente
          </Badge>
        )}
      </div>
      <Input
        id={id}
        type="time"
        className="h-11"
        value={minutesToHhmm(value)}
        onChange={(e) => onChange(hhmmToMinutes(e.target.value))}
      />
    </div>
  );
}

function ManualKpiCard({
  kpi,
  value,
  dailyCents,
  penaltyCents,
  enabled,
  photosEnabled,
  readOnly,
  onChange,
}: {
  kpi: ManualKpiKey;
  value: ManualValue | undefined;
  dailyCents: number;
  penaltyCents: number;
  enabled: boolean;
  photosEnabled: boolean;
  readOnly: boolean;
  onChange: (patch: Partial<ManualValue> | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const label = MANUAL_KPI_LABELS[kpi];
  const incident = value?.status === "INCIDENT";

  async function upload(file: File) {
    setUploading(true);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/uploads", { method: "POST", body });
    setUploading(false);
    const json = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
    if (!res.ok || !json.key) {
      toast.error(json.error ?? "No se ha podido subir la foto");
      return;
    }
    onChange({ photoKey: json.key });
    toast.success("Foto subida");
  }

  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        incident && "border-red-200 bg-red-50/50",
        !enabled && "opacity-60",
      )}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">
          {formatCents(dailyCents)}/día
          {penaltyCents > 0 && ` · −${formatCents(penaltyCents)}/incidencia`}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={label}>
        <Button
          type="button"
          size="xl"
          variant={value?.status === "OK" ? "default" : "outline"}
          aria-pressed={value?.status === "OK"}
          className={cn(value?.status === "OK" && "bg-emerald-600 hover:bg-emerald-600/90")}
          onClick={() => onChange(value?.status === "OK" ? null : { status: "OK", incidents: 0 })}
        >
          <Check aria-hidden /> OK
        </Button>
        <Button
          type="button"
          size="xl"
          variant={incident ? "destructive" : "outline"}
          aria-pressed={incident}
          className={cn(incident && "bg-red-600 text-white hover:bg-red-600/90")}
          onClick={() =>
            onChange(
              incident
                ? null
                : { status: "INCIDENT", incidents: Math.max(1, value?.incidents ?? 1) },
            )
          }
        >
          <X aria-hidden /> Incidencia
        </Button>
      </div>
      {!value && <p className="mt-2 text-xs text-muted-foreground">Sin valorar</p>}
      {incident && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-sm">Nº de incidencias</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label="Una menos"
                disabled={value.incidents <= 1}
                onClick={() => onChange({ incidents: value.incidents - 1 })}
              >
                <Minus aria-hidden />
              </Button>
              <span
                className="w-8 text-center text-lg font-semibold tabular-nums"
                aria-live="polite"
              >
                {value.incidents}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label="Una más"
                disabled={value.incidents >= 50}
                onClick={() => onChange({ incidents: value.incidents + 1 })}
              >
                <Plus aria-hidden />
              </Button>
            </div>
          </div>
          <Textarea
            aria-label={`Nota sobre ${label}`}
            placeholder="¿Qué ha pasado?"
            value={value.note ?? ""}
            onChange={(e) => onChange({ note: e.target.value || null })}
          />
          <div className="flex flex-wrap items-center gap-2">
            {value.photoKey && (
              <a
                href={`/api/files/${value.photoKey}`}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary underline"
              >
                Ver foto
              </a>
            )}
            {photosEnabled && !readOnly && (
              <Label
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-normal",
                  uploading && "opacity-60",
                )}
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Camera className="size-4" aria-hidden />
                )}
                {value.photoKey ? "Cambiar foto" : "Añadir foto"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                    e.target.value = "";
                  }}
                />
              </Label>
            )}
            {value.photoKey && !readOnly && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange({ photoKey: null })}
              >
                Quitar foto
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
