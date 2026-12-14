import "server-only";
import { Prisma } from "@/lib/generated/prisma/client";
import type { Db } from "@/lib/server/db-types";

export interface Actor {
  id: string;
  email: string;
  ip?: string | null;
}

/** Actor del sistema (cron de sincronización). */
export const SYSTEM_ACTOR: Actor = { id: "system", email: "sistema" };

export interface AuditEntry {
  action: string;
  entity: string;
  entityId?: string | null;
  field?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

function json(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  // Normaliza Date y otros tipos a JSON plano.
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/** Guarda entradas de auditoría (quién, cuándo, valor anterior → nuevo). */
export async function audit(db: Db, actor: Actor, entries: AuditEntry[]): Promise<void> {
  if (entries.length === 0) return;
  await db.auditLog.createMany({
    data: entries.map((e) => ({
      userId: actor.id === SYSTEM_ACTOR.id ? null : actor.id,
      userEmail: actor.email,
      ip: actor.ip ?? null,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId ?? null,
      field: e.field ?? null,
      before: json(e.before),
      after: json(e.after),
      reason: e.reason ?? null,
    })),
  });
}

/** Una entrada por cada campo que cambia. */
export function diffEntries(
  base: Omit<AuditEntry, "field" | "before" | "after">,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  fields: readonly string[],
): AuditEntry[] {
  const entries: AuditEntry[] = [];
  for (const field of fields) {
    const prev = before ? (before[field] ?? null) : null;
    const next = after[field] ?? null;
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      entries.push({ ...base, field, before: prev, after: next });
    }
  }
  return entries;
}
