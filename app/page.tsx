import Image from "next/image";

// Página provisional de la Fase 0. En la Fase 2 redirige a /hoy o /login según la sesión.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <Image
        src="/brand/fayfrio-logo.png"
        alt="FayFrio, logística integral"
        width={315}
        height={117}
        priority
        className="h-auto w-48"
      />
      <h1 className="text-2xl font-semibold tracking-tight">Indicadores de calidad de choferes</h1>
      <p className="text-muted-foreground">Aplicación en construcción. Fase 0: entorno listo.</p>
      <p className="text-xs text-muted-foreground">Desarrollado por Cloudin Hosting</p>
    </main>
  );
}
