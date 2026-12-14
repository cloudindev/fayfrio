"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function StaffError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-xl border bg-background px-6 py-12 text-center"
      role="alert"
    >
      <TriangleAlert className="size-8 text-destructive" aria-hidden />
      <p className="font-medium">No se ha podido cargar esta página</p>
      <p className="max-w-md text-sm text-muted-foreground">
        Puede ser un problema puntual de conexión con la base de datos. Si se repite, avisa a
        Cloudin
        {error.digest ? ` indicando el código ${error.digest}` : ""}.
      </p>
      <Button onClick={reset}>Reintentar</Button>
    </div>
  );
}
