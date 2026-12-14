import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Image
            src="/brand/fayfrio-logo.png"
            alt="FayFrio, logística integral"
            width={315}
            height={117}
            priority
            className="h-auto w-44"
          />
          <p className="text-sm text-muted-foreground">Indicadores de calidad de choferes</p>
        </div>
        {children}
        <p className="text-center text-xs text-muted-foreground">
          Desarrollado por Cloudin Hosting
        </p>
      </div>
    </main>
  );
}
