"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  createAdjustmentAction,
  deleteAdjustmentAction,
  settleMaterialAction,
} from "@/app/(staff)/choferes/actions";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatIsoDate } from "@/lib/format";
import { ADJUSTMENT_LABELS } from "@/lib/kpi-engine/config";
import { ADJUSTMENT_TYPES, type AdjustmentType } from "@/lib/kpi-engine/types";

export interface AdjustmentRow {
  id: string;
  type: AdjustmentType;
  date: string;
  percent: number | null;
  note: string | null;
  auto: boolean;
  sourceId: string | null;
  settledAt: string | null;
  month: string;
}

export function AdjustmentsPanel(props: {
  driverId: string;
  month: string;
  today: string;
  rows: AdjustmentRow[];
  canEdit: boolean;
  canDelete: boolean;
  canSettle: boolean;
  maxInfraction: number;
}) {
  const { rows, canEdit, canDelete, canSettle } = props;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Ajustes del mes</CardTitle>
        {canEdit && (
          <CardAction>
            <NewAdjustmentDialog {...props} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin ajustes este mes.</p>
        ) : (
          <ul className="divide-y text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex items-start gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {ADJUSTMENT_LABELS[r.type]}
                    {r.percent !== null && ` (${r.percent} %)`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatIsoDate(r.date)}
                    {r.note && ` · ${r.note}`}
                    {r.auto && " · generado por una sanción"}
                    {r.type === "MATERIAL_PENDIENTE" &&
                      (r.settledAt
                        ? ` · abonado el ${formatIsoDate(r.settledAt)}`
                        : " · pendiente de abono")}
                  </p>
                </div>
                {r.type === "MATERIAL_PENDIENTE" && !r.settledAt && canSettle && (
                  <SettleButton id={r.id} today={props.today} />
                )}
                {canDelete && !r.sourceId && r.month === props.month && (
                  <DeleteButton id={r.id} label={ADJUSTMENT_LABELS[r.type]} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function NewAdjustmentDialog({
  driverId,
  month,
  today,
  maxInfraction,
}: {
  driverId: string;
  month: string;
  today: string;
  maxInfraction: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [type, setType] = useState<AdjustmentType>("GOLPE");
  const defaultDate = today.startsWith(month) ? today : `${month}-01`;
  const [date, setDate] = useState(defaultDate);
  const [percent, setPercent] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () =>
    start(async () => {
      const res = await createAdjustmentAction({
        driverId,
        type,
        date,
        percent: type === "INFRACCION_LEVE" && percent !== "" ? Number(percent) : null,
        note: note.trim() || null,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.months.length > 1
          ? `Ajuste añadido en ${res.data.months.length} meses`
          : (res.message ?? "Ajuste añadido"),
      );
      setOpen(false);
      setNote("");
      setPercent("");
      setErrors({});
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus aria-hidden /> Añadir
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo ajuste</DialogTitle>
          <DialogDescription>
            Reduce el total del mes. Se aplican en orden y cada uno sobre el resultado del anterior.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="adj-type">Tipo</Label>
            <Select value={type} onValueChange={(v) => setType(v as AdjustmentType)}>
              <SelectTrigger id="adj-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ADJUSTMENT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {ADJUSTMENT_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="adj-date">Fecha</Label>
            <Input
              id="adj-date"
              type="date"
              value={date}
              min={`${month}-01`}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={!!errors.date}
            />
            {errors.date && <p className="text-xs text-destructive">{errors.date}</p>}
          </div>
          {type === "INFRACCION_LEVE" && (
            <div className="grid gap-1.5">
              <Label htmlFor="adj-percent">Porcentaje (máx. {maxInfraction} %)</Label>
              <Input
                id="adj-percent"
                type="number"
                inputMode="numeric"
                min={0}
                max={maxInfraction}
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                aria-invalid={!!errors.percent}
              />
              {errors.percent && <p className="text-xs text-destructive">{errors.percent}</p>}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="adj-note">Nota</Label>
            <Textarea
              id="adj-note"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Guardando…" : "Añadir ajuste"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${label}`}>
          <Trash2 aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar ajuste</DialogTitle>
          <DialogDescription>
            Se borrará «{label}» y, si es una sanción, los meses que generó. Queda registrado en la
            auditoría.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={`del-${id}`}>Motivo (opcional)</Label>
          <Textarea
            id={`del-${id}`}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteAdjustmentAction({ id, reason: reason.trim() || null });
                if (!res.ok) return void toast.error(res.error);
                toast.success(res.message ?? "Eliminado");
                setOpen(false);
                router.refresh();
              })
            }
          >
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SettleButton({ id, today }: { id: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Abonado
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar deterioro como abonado</DialogTitle>
          <DialogDescription>
            Desde el mes de abono el chofer vuelve a cobrar el bonus.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={`settle-${id}`}>Fecha de abono</Label>
          <Input
            id={`settle-${id}`}
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await settleMaterialAction({ id, settledAt: date });
                if (!res.ok) return void toast.error(res.error);
                toast.success(res.message ?? "Guardado");
                setOpen(false);
                router.refresh();
              })
            }
          >
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
