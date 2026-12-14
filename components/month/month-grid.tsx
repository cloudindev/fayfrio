import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { weekdayShort } from "@/lib/dates";
import { KPI_LABELS } from "@/lib/kpi-engine/config";
import { monthDates } from "@/lib/kpi-engine/calendar";
import { KPI_KEYS, type Cell, type MonthBreakdown } from "@/lib/kpi-engine/types";

const num = (cents: number) =>
  (cents / 100).toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  } as Intl.NumberFormatOptions);

function cellClass(c: Cell) {
  switch (c.status) {
    case "EARNED":
      return "text-foreground";
    case "PENALTY":
      return "bg-red-50 text-red-700 font-medium";
    case "NOT_MET":
      return "bg-amber-50 text-amber-800";
    case "PENDING":
      return "bg-amber-50/60 text-amber-700";
    default:
      return "text-muted-foreground";
  }
}

/** Cuadrícula KPIs × días, como la hoja de FayFrio. Cada celda tiene un tooltip con el motivo. */
export function MonthGrid({
  breakdown,
  driverId,
}: {
  breakdown: MonthBreakdown;
  driverId?: string;
}) {
  const dates = monthDates(breakdown.month);
  const byDate = new Map(breakdown.days.map((d) => [d.date, d]));
  return (
    <div
      className="overflow-x-auto rounded-xl border bg-background"
      role="region"
      aria-label="Hoja mensual"
      tabIndex={0}
    >
      <table className="w-max min-w-full border-collapse text-xs">
        <caption className="sr-only">KPIs por día del mes, con totales por KPI y por día</caption>
        <thead>
          <tr className="bg-muted/60">
            <th
              scope="col"
              className="sticky left-0 z-10 min-w-44 border-b bg-muted px-3 py-2 text-left font-medium"
            >
              KPI
            </th>
            {dates.map((d) => {
              const day = byDate.get(d);
              return (
                <th
                  key={d}
                  scope="col"
                  className={cn(
                    "border-b border-l px-1.5 py-1 text-center font-medium",
                    !day && "text-muted-foreground",
                  )}
                >
                  {driverId ? (
                    <Link
                      href={`/partes/${driverId}/${d}`}
                      className="block hover:text-primary hover:underline"
                    >
                      <span className="block">{Number(d.slice(8))}</span>
                      <span className="block text-[10px] font-normal text-muted-foreground">
                        {weekdayShort(d)}
                      </span>
                    </Link>
                  ) : (
                    <>
                      <span className="block">{Number(d.slice(8))}</span>
                      <span className="block text-[10px] font-normal text-muted-foreground">
                        {weekdayShort(d)}
                      </span>
                    </>
                  )}
                </th>
              );
            })}
            <th
              scope="col"
              className="border-b border-l bg-muted px-3 py-2 text-right font-semibold"
            >
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {KPI_KEYS.map((kpi) => (
            <tr key={kpi} className="hover:bg-muted/30">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b bg-background px-3 py-1.5 text-left font-normal"
              >
                {KPI_LABELS[kpi]}
              </th>
              {dates.map((d) => {
                const day = byDate.get(d);
                if (!day) return <td key={d} className="border-b border-l bg-muted/20" />;
                if (!day.worked)
                  return (
                    <td
                      key={d}
                      className="border-b border-l bg-muted/40 text-center text-muted-foreground"
                    >
                      ·
                    </td>
                  );
                const c = day.cells[kpi];
                return (
                  <td
                    key={d}
                    className={cn("border-b border-l p-0 text-right tabular-nums", cellClass(c))}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          tabIndex={0}
                          className="block cursor-default px-1.5 py-1.5 outline-none focus-visible:ring-2"
                        >
                          {c.status === "PENDING"
                            ? "?"
                            : c.status === "NO_DATA"
                              ? "—"
                              : num(c.amountCents)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-64">{c.reason}</TooltipContent>
                    </Tooltip>
                  </td>
                );
              })}
              <td className="border-b border-l bg-muted/40 px-3 py-1.5 text-right font-medium tabular-nums">
                {num(breakdown.kpiTotals[kpi])}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-muted/60 font-semibold">
            <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left">
              Total día
            </th>
            {dates.map((d) => {
              const day = byDate.get(d);
              return (
                <td
                  key={d}
                  className={cn(
                    "border-l px-1.5 py-2 text-right tabular-nums",
                    day && day.totalCents < 0 && "text-red-700",
                  )}
                >
                  {day && day.worked ? num(day.totalCents) : ""}
                </td>
              );
            })}
            <td className="border-l bg-muted px-3 py-2 text-right tabular-nums">
              {num(breakdown.subtotalCents)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
