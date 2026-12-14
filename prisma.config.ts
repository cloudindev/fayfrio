import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migraciones: conexión directa / pooler en modo sesión (DIRECT_URL, puerto 5432).
// La app usa DATABASE_URL (pooler en modo transacción, puerto 6543).
// Opcional aquí para que `prisma generate` funcione sin BD (postinstall, build en Vercel).
const migrationUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  ...(migrationUrl
    ? {
        datasource: {
          url: migrationUrl,
          // Solo en desarrollo, para `prisma migrate dev` / `migrate diff` (BD temporal).
          ...(process.env.SHADOW_DATABASE_URL
            ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL }
            : {}),
        },
      }
    : {}),
});
