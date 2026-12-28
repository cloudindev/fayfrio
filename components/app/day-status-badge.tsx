import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { DriverDayStatus } from "@/lib/server/today";

export const DAY_STATUS: Record<DriverDayStatus, { label: string; className: string }> = {
  COMPLETE: { label: "Completo", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  SELF_REPORTED: {
    label: "Autoevaluado por el chofer",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  TO_REVIEW: {
    label: "Pendiente de valorar",
    className: "bg-amber-50 text-amber-900 border-amber-200",
  },
  INCIDENTS: { label: "Con incidencias", className: "bg-red-50 text-red-800 border-red-200" },
  NO_SYNC: { label: "Sin datos de sincronización", className: "bg-muted text-muted-foreground" },
  NOT_WORKED: { label: "No trabaja", className: "bg-slate-50 text-slate-600 border-slate-200" },
};

export function DayStatusBadge({ status }: { status: DriverDayStatus }) {
  const s = DAY_STATUS[status];
  return (
    <Badge variant="outline" className={cn("font-medium", s.className)}>
      {s.label}
    </Badge>
  );
}
