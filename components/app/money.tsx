import { cn } from "@/lib/utils";
import { formatCents } from "@/lib/format";

/** Importe en céntimos con formato es-ES y color según el signo. */
export function Money({
  cents,
  className,
  signed = false,
}: {
  cents: number;
  className?: string;
  signed?: boolean;
}) {
  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        signed && cents < 0 && "text-destructive",
        signed && cents > 0 && "text-emerald-700",
        className,
      )}
    >
      {formatCents(cents)}
    </span>
  );
}
