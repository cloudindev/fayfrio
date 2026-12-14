"use client";

import { Lock, LockOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { closeMonthAction, reopenMonthAction } from "@/app/(staff)/liquidaciones/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCents } from "@/lib/format";

export function CloseMonthButton({
  month,
  label,
  isCurrent,
  drivers,
}: {
  month: string;
  label: string;
  isCurrent: boolean;
  drivers: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button>
          <Lock aria-hidden /> Cerrar mes
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cerrar {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            Se congelará la liquidación de {drivers} chofer(es). Después ningún parte, ajuste,
            sincronización ni cambio de configuración modificará este mes. Solo un administrador
            podrá reabrirlo indicando el motivo.
            {isCurrent && " Atención: el mes todavía no ha terminado."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await closeMonthAction(month);
                if (!res.ok) return void toast.error(res.error);
                toast.success(
                  `Mes cerrado: ${res.data.drivers} choferes, ${formatCents(res.data.totalCents)}`,
                );
                router.refresh();
              });
            }}
          >
            {pending ? "Cerrando…" : "Cerrar mes"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ReopenMonthButton({ month, label }: { month: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline">
          <LockOpen aria-hidden /> Reabrir
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Reabrir {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            Se descartará la liquidación congelada y los importes volverán a calcularse con los
            datos y la configuración actuales. Queda registrado en la auditoría.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="reopen-reason">Motivo (obligatorio)</Label>
          <Textarea
            id="reopen-reason"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending || reason.trim().length < 5}
            onClick={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await reopenMonthAction({ month, reason });
                if (!res.ok) return void toast.error(res.error);
                toast.success(res.message ?? "Mes reabierto");
                setOpen(false);
                router.refresh();
              });
            }}
          >
            Reabrir mes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
