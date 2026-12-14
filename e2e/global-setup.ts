import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { Client } from "pg";
import { E2E_DATABASE_URL } from "../playwright.config";
import { E2E_PASSWORD } from "./support/env";

/** Vacía la BD de E2E, aplica las migraciones y siembra usuarios y partes de demo. */
export default async function globalSetup() {
  if (process.env.E2E_BASE_URL) return; // contra un despliegue no se toca la BD
  if (!/127\.0\.0\.1|localhost/.test(E2E_DATABASE_URL))
    throw new Error("Los E2E solo vacían una BD local.");
  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await client.end();
  const env = {
    ...process.env,
    DATABASE_URL: E2E_DATABASE_URL,
    DIRECT_URL: E2E_DATABASE_URL,
    SHADOW_DATABASE_URL: "",
  };
  execFileSync("pnpm", ["prisma", "migrate", "deploy"], { env, stdio: "inherit" });
  execFileSync("pnpm", ["tsx", "prisma/seed.ts"], {
    env: { ...env, SEED_PASSWORD: E2E_PASSWORD, SEED_DEMO: "1" },
    stdio: "inherit",
  });
  rmSync("e2e/.auth", { recursive: true, force: true });
  rmSync("storage-e2e", { recursive: true, force: true });
}
