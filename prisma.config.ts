import "dotenv/config";
import { defineConfig } from "prisma/config";

// DATABASE_URL es opcional aquí para que `prisma generate` funcione sin BD
// (postinstall, build de Docker). Migraciones y seed sí la necesitan.
const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
