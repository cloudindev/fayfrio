"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Selector de fecha (?fecha=YYYY-MM-DD) con día anterior / siguiente. */
export function DateNav({ date, max }: { date: string; max?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const next = new URLSearchParams(params);
    next.set("fecha", value);
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon-lg"
        aria-label="Día anterior"
        onClick={() => go(shift(date, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <Input
        type="date"
        aria-label="Fecha"
        value={date}
        max={max}
        onChange={(e) => go(e.target.value)}
        className="h-9 w-40"
      />
      <Button
        variant="outline"
        size="icon-lg"
        aria-label="Día siguiente"
        disabled={max !== undefined && date >= max}
        onClick={() => go(shift(date, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
