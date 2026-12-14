// Página provisional de la Fase 0. En la Fase 2 redirige a /hoy o /login según la sesión.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-6">
      <p className="text-sm font-medium text-muted-foreground">Cloudin Hosting · FayFrio</p>
      <h1 className="text-2xl font-semibold tracking-tight">Indicadores de calidad de choferes</h1>
      <p className="text-muted-foreground">Aplicación en construcción. Fase 0: entorno listo.</p>
    </main>
  );
}
