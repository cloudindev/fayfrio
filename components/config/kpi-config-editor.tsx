"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveConfigAction } from "@/app/(staff)/configuracion/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { parseEuros } from "@/lib/format";
import { ADJUSTMENT_LABELS, KPI_LABELS, type KpiConfig } from "@/lib/kpi-engine/config";
import { ADJUSTMENT_TYPES, MANUAL_KPI_KEYS, PALLET_SIZES } from "@/lib/kpi-engine/types";

type Path = Array<string | number>;
type Errors = Record<string, string>;

function setIn<T>(obj: T, path: Path, value: unknown): T {
  const copy = structuredClone(obj) as Record<string | number, unknown>;
  let cur = copy;
  for (const key of path.slice(0, -1)) cur = cur[key] as Record<string | number, unknown>;
  cur[path[path.length - 1]!] = value;
  return copy as T;
}
function getIn(obj: unknown, path: Path): unknown {
  return path.reduce<unknown>((acc, k) => (acc as Record<string | number, unknown>)[k], obj);
}
const key = (path: Path) => ["values", ...path].join(".");

const centsToText = (c: number) => (c / 100).toFixed(2).replace(".", ",");

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function KpiConfigEditor({
  initial,
  initialMonth,
  minMonth: _minMonth,
  readOnly,
  baseLabel,
}: {
  initial: KpiConfig;
  initialMonth: string;
  minMonth: string;
  readOnly: boolean;
  baseLabel: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<KpiConfig>(initial);
  const [month, setMonth] = useState(initialMonth);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const dirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initial),
    [values, initial],
  );

  const ctx: FieldCtx = {
    values,
    errors,
    readOnly,
    set: (p, v) => setValues((cur) => setIn(cur, p, v)),
  };
  const k = values.kpis;

  const save = () =>
    start(async () => {
      const res = await saveConfigAction({
        effectiveMonth: month,
        note: note.trim() || null,
        values,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      setErrors({});
      toast.success(res.message ?? "Guardado");
      router.refresh();
    });

  const errorList = Object.entries(errors);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Partiendo de la versión {baseLabel}. Los importes son <strong>mensuales</strong>: el importe
        diario es el mensual entre el divisor del mes (truncado al céntimo).
      </p>

      <Section title="Reglas generales">
        <Grid>
          <SelectField
            ctx={ctx}
            path={["dayDivisorMode"]}
            label="Divisor del día"
            options={[
              ["FIXED", "Fijo"],
              ["WORKING_DAYS", "Días laborables del mes"],
            ]}
          />
          {values.dayDivisorMode === "FIXED" && (
            <IntField ctx={ctx} path={["fixedDivisor"]} label="Divisor fijo" min={1} max={31} />
          )}
          <SelectField
            ctx={ctx}
            path={["blockRounding"]}
            label="Tramos de 15′"
            options={[
              ["CEIL", "Tramo empezado cuenta (16′ = 2)"],
              ["FLOOR", "Solo tramos completos (16′ = 1)"],
            ]}
          />
          <SelectField
            ctx={ctx}
            path={["manualMissingAs"]}
            label="KPI manual sin valorar"
            options={[
              ["PENDING", "Pendiente (no suma)"],
              ["OK", "Cuenta como cumplido"],
            ]}
          />
          <BoolField
            ctx={ctx}
            path={["dailyFloorZero"]}
            label="El total de un día no baja de 0 €"
          />
          <BoolField
            ctx={ctx}
            path={["monthlyFloorZero"]}
            label="El total del mes no baja de 0 €"
          />
        </Grid>
        {values.dayDivisorMode === "WORKING_DAYS" && (
          <div className="mt-4 space-y-3">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Días laborables</legend>
              <div className="flex flex-wrap gap-3">
                {WEEKDAYS.map((d, i) => (
                  <label key={d} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      disabled={readOnly}
                      checked={values.workingWeekdays.includes(i)}
                      onCheckedChange={(c) =>
                        ctx.set(
                          ["workingWeekdays"],
                          c
                            ? [...values.workingWeekdays, i].sort()
                            : values.workingWeekdays.filter((x) => x !== i),
                        )
                      }
                    />
                    {d}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-1.5">
              <Label htmlFor="holidays">Festivos (uno por línea, AAAA-MM-DD)</Label>
              <Textarea
                id="holidays"
                disabled={readOnly}
                defaultValue={values.holidays.join("\n")}
                onBlur={(e) => ctx.set(["holidays"], e.target.value.split(/\s+/).filter(Boolean))}
              />
              <FieldError ctx={ctx} path={["holidays"]} />
            </div>
          </div>
        )}
      </Section>

      <Section
        title={KPI_LABELS.TRUCK_TYPE}
        enabledPath={["kpis", "TRUCK_TYPE", "enabled"]}
        ctx={ctx}
      >
        <Grid>
          {PALLET_SIZES.map((p) => (
            <EuroField
              key={p}
              ctx={ctx}
              path={["kpis", "TRUCK_TYPE", "amountsByPallets", String(p)]}
              label={`${p} palés`}
            />
          ))}
        </Grid>
      </Section>

      <Section
        title={KPI_LABELS.DELIVERIES}
        enabledPath={["kpis", "DELIVERIES", "enabled"]}
        ctx={ctx}
      >
        <div className="space-y-2">
          {k.DELIVERIES.tiers.map((t, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_1.4fr_auto] items-end gap-2">
              <IntField
                ctx={ctx}
                path={["kpis", "DELIVERIES", "tiers", i, "min"]}
                label={i === 0 ? "Desde" : ""}
                ariaLabel={`Tramo ${i + 1} desde`}
                min={0}
              />
              <NullableIntField
                ctx={ctx}
                path={["kpis", "DELIVERIES", "tiers", i, "max"]}
                label={i === 0 ? "Hasta (vacío = sin tope)" : ""}
                ariaLabel={`Tramo ${i + 1} hasta`}
              />
              <EuroField
                ctx={ctx}
                path={["kpis", "DELIVERIES", "tiers", i, "monthlyCents"]}
                label={i === 0 ? "Importe mensual" : ""}
                ariaLabel={`Tramo ${i + 1} importe`}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Quitar tramo ${i + 1}`}
                disabled={readOnly || k.DELIVERIES.tiers.length === 1}
                onClick={() =>
                  ctx.set(
                    ["kpis", "DELIVERIES", "tiers"],
                    k.DELIVERIES.tiers.filter((_, j) => j !== i),
                  )
                }
              >
                <Trash2 aria-hidden />
              </Button>
              <div className="col-span-4">
                <FieldError ctx={ctx} path={["kpis", "DELIVERIES", "tiers", i]} />
              </div>
            </div>
          ))}
          {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const last = k.DELIVERIES.tiers[k.DELIVERIES.tiers.length - 1]!;
                const newMin = (last.max ?? last.min) + 1;
                const tiers = [
                  ...k.DELIVERIES.tiers.slice(0, -1),
                  { ...last, max: last.max ?? last.min },
                  { min: newMin, max: null, monthlyCents: last.monthlyCents },
                ];
                ctx.set(["kpis", "DELIVERIES", "tiers"], tiers);
              }}
            >
              <Plus aria-hidden /> Añadir tramo
            </Button>
          )}
          <BoolField
            ctx={ctx}
            path={["kpis", "DELIVERIES", "zeroIfUnjustifiedPending"]}
            label="0 € si hay entregas pendientes sin justificar"
          />
        </div>
      </Section>

      <Section title={KPI_LABELS.TRANSIT} enabledPath={["kpis", "TRANSIT", "enabled"]} ctx={ctx}>
        <Grid>
          <BoolField
            ctx={ctx}
            path={["kpis", "TRANSIT", "cityUsesTruckAmount"]}
            label="Ciudad = importe del tipo de camión"
          />
          {!k.TRANSIT.cityUsesTruckAmount && (
            <EuroField ctx={ctx} path={["kpis", "TRANSIT", "cityMonthlyCents"]} label="Ciudad" />
          )}
          <EuroField
            ctx={ctx}
            path={["kpis", "TRANSIT", "industrialMonthlyCents"]}
            label="Polígono"
          />
        </Grid>
      </Section>

      <Section title="Carga / descarga" enabledPath={["kpis", "LOADING", "enabled"]} ctx={ctx}>
        <Grid>
          <SelectField
            ctx={ctx}
            path={["kpis", "LOADING", "mode"]}
            label="KPI vigente"
            options={[
              ["PLATFORM_EXCESS", "Carga < 60′ + exceso en plataforma"],
              ["UNLOADING_30", "Descarga en 30′"],
            ]}
          />
          <EuroField ctx={ctx} path={["kpis", "LOADING", "monthlyCents"]} label="Importe mensual" />
          {k.LOADING.mode === "PLATFORM_EXCESS" ? (
            <>
              <IntField
                ctx={ctx}
                path={["kpis", "LOADING", "maxLoadingMinutes"]}
                label="Carga en menos de (min)"
                min={0}
              />
              <EuroField
                ctx={ctx}
                path={["kpis", "LOADING", "platformExcessPenaltyCents"]}
                label="Penalización exceso plataforma"
              />
              <SelectField
                ctx={ctx}
                path={["kpis", "LOADING", "platformExcessPenaltyPer"]}
                label="Se aplica"
                options={[
                  ["BLOCK", "Por tramo"],
                  ["DAY", "Una vez al día"],
                ]}
              />
              {k.LOADING.platformExcessPenaltyPer === "BLOCK" && (
                <IntField
                  ctx={ctx}
                  path={["kpis", "LOADING", "platformExcessBlockMinutes"]}
                  label="Minutos por tramo"
                  min={1}
                />
              )}
            </>
          ) : (
            <IntField
              ctx={ctx}
              path={["kpis", "LOADING", "maxUnloadingMinutes"]}
              label="Descarga en máximo (min)"
              min={0}
            />
          )}
        </Grid>
      </Section>

      {(["END_OF_DAY", "OVERTIME"] as const).map((kpi) => (
        <Section key={kpi} title={KPI_LABELS[kpi]} enabledPath={["kpis", kpi, "enabled"]} ctx={ctx}>
          <Grid>
            <EuroField ctx={ctx} path={["kpis", kpi, "monthlyCents"]} label="Importe mensual" />
            <EuroField
              ctx={ctx}
              path={["kpis", kpi, "penaltyPerBlockCents"]}
              label="Penalización por tramo"
            />
            <IntField
              ctx={ctx}
              path={["kpis", kpi, "blockMinutes"]}
              label="Minutos por tramo"
              min={1}
            />
            <IntField
              ctx={ctx}
              path={["kpis", kpi, "toleranceMinutes"]}
              label="Tolerancia (min)"
              min={0}
            />
            {kpi === "END_OF_DAY" && (
              <SelectField
                ctx={ctx}
                path={["kpis", "END_OF_DAY", "direction"]}
                label="Penaliza"
                options={[
                  ["BOTH", "Retraso y adelanto"],
                  ["LATE_ONLY", "Solo retraso"],
                ]}
              />
            )}
          </Grid>
        </Section>
      ))}

      <Section title={KPI_LABELS.ZONE} enabledPath={["kpis", "ZONE", "enabled"]} ctx={ctx}>
        <Grid>
          <EuroField
            ctx={ctx}
            path={["kpis", "ZONE", "amountsByZone", "ORIENTE"]}
            label="Oriente"
          />
          <EuroField
            ctx={ctx}
            path={["kpis", "ZONE", "amountsByZone", "OCCIDENTE"]}
            label="Occidente"
          />
        </Grid>
      </Section>

      <Section title="KPIs que valora el jefe de tráfico">
        <div className="divide-y">
          {MANUAL_KPI_KEYS.map((kpi) => (
            <div
              key={kpi}
              className="grid items-end gap-3 py-3 first:pt-0 sm:grid-cols-[1.3fr_1fr_1fr]"
            >
              <BoolField ctx={ctx} path={["kpis", kpi, "enabled"]} label={KPI_LABELS[kpi]} />
              <EuroField ctx={ctx} path={["kpis", kpi, "monthlyCents"]} label="Importe mensual" />
              <EuroField
                ctx={ctx}
                path={["kpis", kpi, "penaltyPerIncidentCents"]}
                label="Penalización por incidencia"
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Ajustes mensuales (% que se resta)">
        <Grid>
          {(
            [
              "GOLPE",
              "ROTURA",
              "REITERACION",
              "INFRACCION_GRAVE",
              "SUSPENSION",
              "REGISTRO_ERRONEO",
              "MATERIAL_PENDIENTE",
            ] as const
          ).map((t) => (
            <IntField
              key={t}
              ctx={ctx}
              path={["adjustmentPercents", t]}
              label={`${ADJUSTMENT_LABELS[t]} (%)`}
              min={0}
              max={100}
            />
          ))}
          <IntField
            ctx={ctx}
            path={["adjustmentPercents", "INFRACCION_LEVE_MAX"]}
            label="Infracción leve: máximo (%)"
            min={0}
            max={100}
          />
          <IntField
            ctx={ctx}
            path={["sanctionMonths", "SUSPENSION"]}
            label="Suspensión: meses"
            min={1}
            max={24}
          />
          <IntField
            ctx={ctx}
            path={["sanctionMonths", "REGISTRO_ERRONEO"]}
            label="Registro erróneo: meses"
            min={1}
            max={24}
          />
        </Grid>
        <div className="mt-4 space-y-3">
          <BoolField
            ctx={ctx}
            path={["reiteration", "auto"]}
            label="Detectar la reiteración automáticamente"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <IntField
              ctx={ctx}
              path={["reiteration", "windowMonths"]}
              label="Reiteración: 2 en menos de (meses)"
              min={1}
              max={24}
            />
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Cuentan para la reiteración</legend>
              <div className="flex flex-wrap gap-3">
                {ADJUSTMENT_TYPES.filter((t) => t !== "REITERACION").map((t) => (
                  <label key={t} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      disabled={readOnly}
                      checked={values.reiteration.types.includes(t)}
                      onCheckedChange={(c) =>
                        ctx.set(
                          ["reiteration", "types"],
                          c
                            ? [...values.reiteration.types, t]
                            : values.reiteration.types.filter((x) => x !== t),
                        )
                      }
                    />
                    {ADJUSTMENT_LABELS[t]}
                  </label>
                ))}
              </div>
              <FieldError ctx={ctx} path={["reiteration", "types"]} />
            </fieldset>
          </div>
        </div>
      </Section>

      {!readOnly && (
        <Card className="z-10 sm:sticky sm:bottom-3 sm:shadow-lg">
          <CardContent className="space-y-3">
            {errorList.length > 0 && (
              <ul className="list-disc pl-5 text-sm text-destructive" role="alert">
                {errorList.slice(0, 6).map(([p, m]) => (
                  <li key={p}>{m}</li>
                ))}
              </ul>
            )}
            <div className="grid items-end gap-3 sm:grid-cols-[10rem_1fr_auto]">
              <div className="grid gap-1.5">
                <Label htmlFor="cfg-month">En vigor desde</Label>
                <Input
                  id="cfg-month"
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cfg-note">Motivo del cambio</Label>
                <Input
                  id="cfg-note"
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="p. ej. Nuevos importes 2027"
                />
              </div>
              <Button size="lg" onClick={save} disabled={pending}>
                {pending ? "Guardando…" : dirty ? "Guardar versión" : "Guardar sin cambios"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

interface FieldCtx {
  values: KpiConfig;
  errors: Errors;
  readOnly: boolean;
  set: (path: Path, value: unknown) => void;
}

function Section({
  title,
  children,
  enabledPath,
  ctx,
}: {
  title: string;
  children: React.ReactNode;
  enabledPath?: Path;
  ctx?: FieldCtx;
}) {
  const enabled = enabledPath && ctx ? (getIn(ctx.values, enabledPath) as boolean) : true;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {!enabled && <CardDescription>Desactivado: no suma ni resta.</CardDescription>}
        </div>
        {enabledPath && ctx && (
          <Switch
            aria-label={`${title}: activo`}
            disabled={ctx.readOnly}
            checked={enabled}
            onCheckedChange={(c) => ctx.set(enabledPath, c)}
          />
        )}
      </CardHeader>
      {enabled && <CardContent>{children}</CardContent>}
    </Card>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

function FieldError({ ctx, path }: { ctx: FieldCtx; path: Path }) {
  const msg = ctx.errors[key(path)];
  return msg ? <p className="text-xs text-destructive">{msg}</p> : null;
}

function EuroField({
  ctx,
  path,
  label,
  ariaLabel,
}: {
  ctx: FieldCtx;
  path: Path;
  label: string;
  ariaLabel?: string;
}) {
  const cents = getIn(ctx.values, path) as number;
  const [text, setText] = useState(centsToText(cents));
  const [invalid, setInvalid] = useState(false);
  const id = `f-${key(path)}`;
  return (
    <div className="grid gap-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <div className="relative">
        <Input
          id={id}
          aria-label={ariaLabel}
          inputMode="decimal"
          disabled={ctx.readOnly}
          value={text}
          aria-invalid={invalid || !!ctx.errors[key(path)]}
          className="pr-7 text-right tabular-nums"
          onChange={(e) => {
            setText(e.target.value);
            const v = parseEuros(e.target.value);
            setInvalid(v === null);
            if (v !== null) ctx.set(path, v);
          }}
          onBlur={() => !invalid && setText(centsToText(getIn(ctx.values, path) as number))}
        />
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">
          €
        </span>
      </div>
      {invalid && <p className="text-xs text-destructive">Importe no válido</p>}
      <FieldError ctx={ctx} path={path} />
    </div>
  );
}

function IntField({
  ctx,
  path,
  label,
  ariaLabel,
  min,
  max,
}: {
  ctx: FieldCtx;
  path: Path;
  label: string;
  ariaLabel?: string;
  min?: number;
  max?: number;
}) {
  const id = `f-${key(path)}`;
  return (
    <div className="grid gap-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Input
        id={id}
        aria-label={ariaLabel}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        disabled={ctx.readOnly}
        value={String(getIn(ctx.values, path))}
        aria-invalid={!!ctx.errors[key(path)]}
        onChange={(e) =>
          ctx.set(path, e.target.value === "" ? 0 : Math.trunc(Number(e.target.value)))
        }
      />
      <FieldError ctx={ctx} path={path} />
    </div>
  );
}

function NullableIntField({
  ctx,
  path,
  label,
  ariaLabel,
}: {
  ctx: FieldCtx;
  path: Path;
  label: string;
  ariaLabel?: string;
}) {
  const id = `f-${key(path)}`;
  const v = getIn(ctx.values, path) as number | null;
  return (
    <div className="grid gap-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Input
        id={id}
        aria-label={ariaLabel}
        type="number"
        inputMode="numeric"
        min={0}
        placeholder="sin tope"
        disabled={ctx.readOnly}
        value={v === null ? "" : String(v)}
        onChange={(e) =>
          ctx.set(path, e.target.value === "" ? null : Math.trunc(Number(e.target.value)))
        }
      />
    </div>
  );
}

function BoolField({ ctx, path, label }: { ctx: FieldCtx; path: Path; label: string }) {
  const id = `f-${key(path)}`;
  return (
    <div className="flex min-h-9 items-center gap-2">
      <Switch
        id={id}
        disabled={ctx.readOnly}
        checked={getIn(ctx.values, path) as boolean}
        onCheckedChange={(c) => ctx.set(path, c)}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}

function SelectField({
  ctx,
  path,
  label,
  options,
}: {
  ctx: FieldCtx;
  path: Path;
  label: string;
  options: Array<[string, string]>;
}) {
  const id = `f-${key(path)}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        disabled={ctx.readOnly}
        value={getIn(ctx.values, path) as string}
        onValueChange={(v) => ctx.set(path, v)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([value, text]) => (
            <SelectItem key={value} value={value}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
