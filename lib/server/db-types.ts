import type { Prisma, PrismaClient } from "@/lib/generated/prisma/client";

/** Cliente o transacción de Prisma. */
export type Db = PrismaClient | Prisma.TransactionClient;
