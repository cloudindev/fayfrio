import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { buildPgConfig } from "@/lib/db-config";
import { env } from "@/lib/env";

function createPrismaClient() {
  // En Vercel, DATABASE_URL apunta al pooler de Supabase (modo transacción, puerto 6543):
  // pocas conexiones por instancia, el pooler se encarga del resto.
  const adapter = new PrismaPg(buildPgConfig(env().DATABASE_URL));
  return new PrismaClient({
    adapter,
    log: env().NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Cliente Prisma único (reutilizado entre recargas en desarrollo). */
export function db(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}
