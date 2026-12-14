"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { syncNowAction } from "@/app/(staff)/sincronizaciones/actions";
import { Button } from "@/components/ui/button";

const LABEL = { OPTIMOROUTE: "OptimoRoute", SESAME: "Sesame" } as const;
const STATUS = {
  SUCCESS: "ok",
  PARTIAL: "con avisos",
  ERROR: "error",
  SKIPPED: "omitida",
} as const;

export function SyncNowButton({ date, disabled }: { date: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending || disabled}
      onClick={() =>
        start(async () => {
          const res = await syncNowAction(date);
          if (!res.ok) return void toast.error(res.error);
          const summary = res.data
            .map((r) => `${LABEL[r.source]}: ${STATUS[r.status]} (${r.recordsAffected})`)
            .join(" · ");
          const failed = res.data.filter((r) => r.status === "ERROR");
          if (failed.length) toast.error(`${summary}. ${failed.map((f) => f.error).join(" ")}`);
          else toast.success(`Sincronizado. ${summary}`);
          router.refresh();
        })
      }
    >
      <RefreshCw aria-hidden className={pending ? "animate-spin" : ""} />
      {pending ? "Sincronizando…" : "Sincronizar ahora"}
    </Button>
  );
}
