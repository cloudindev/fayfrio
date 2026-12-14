import { ChevronRight, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { upperFirst } from "@/lib/format";
import { requirePagePermission } from "@/lib/auth/session";
import { currentMonth, monthLabel } from "@/lib/dates";
import { db } from "@/lib/db";
import { addMonths } from "@/lib/kpi-engine/calendar";

export const metadata: Metadata = { title: "Liquidaciones" };

export default async function SettlementsIndex() {
  await requirePagePermission({ settlement: ["read"] });
  const now = currentMonth();
  const months = Array.from({ length: 12 }, (_, i) => addMonths(now, -i));
  const [periods, totals] = await Promise.all([
    db().monthlyPeriod.findMany({ where: { month: { in: months } } }),
    db().monthlySettlement.groupBy({
      by: ["month"],
      where: { month: { in: months } },
      _sum: { totalCents: true },
      _count: true,
    }),
  ]);
  const periodBy = new Map(periods.map((p) => [p.month, p]));
  const totalBy = new Map(totals.map((t) => [t.month, t]));
  return (
    <>
      <PageHeader
        title="Liquidaciones"
        description="Bonus mensual por chofer. Cierra el mes para congelar los importes."
      />
      <ul className="divide-y rounded-xl border bg-background">
        {months.map((m) => {
          const closed = periodBy.get(m)?.status === "CLOSED";
          const t = totalBy.get(m);
          return (
            <li key={m}>
              <Link
                href={`/liquidaciones/${m}`}
                className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <span className="flex-1 font-medium">{upperFirst(monthLabel(m))}</span>
                {closed ? (
                  <>
                    <span className="hidden text-sm text-muted-foreground sm:inline">
                      {t?._count ?? 0} choferes
                    </span>
                    <Money cents={t?._sum.totalCents ?? 0} className="text-sm font-medium" />
                    <Badge variant="secondary">
                      <Lock aria-hidden /> Cerrado
                    </Badge>
                  </>
                ) : (
                  <Badge variant="outline">{m === now ? "En curso" : "Abierto"}</Badge>
                )}
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
