import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { addMonths } from "@/lib/kpi-engine/calendar";

/** Navegación de meses: `href(month)` construye la URL de cada mes. */
export function MonthNav({ month, max, base }: { month: string; max: string; base: string }) {
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  return (
    <div className="flex items-center gap-1">
      <Button asChild variant="outline" size="icon-lg" aria-label="Mes anterior">
        <Link href={`${base}/${prev}`}>
          <ChevronLeft aria-hidden />
        </Link>
      </Button>
      {next <= max ? (
        <Button asChild variant="outline" size="icon-lg" aria-label="Mes siguiente">
          <Link href={`${base}/${next}`}>
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="icon-lg" aria-label="Mes siguiente" disabled>
          <ChevronRight aria-hidden />
        </Button>
      )}
    </div>
  );
}
