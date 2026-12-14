// Build en Vercel. Las migraciones solo se aplican en despliegues de producción:
// las previews comparten BD y no deben cambiar su esquema.
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DIRECT_URL) {
    console.error("Falta DIRECT_URL (pooler de Supabase en modo sesión) para aplicar migraciones.");
    process.exit(1);
  }
  run("pnpm prisma migrate deploy");
} else {
  console.info(`VERCEL_ENV=${process.env.VERCEL_ENV ?? "local"}: migraciones omitidas.`);
}

run("pnpm next build");
