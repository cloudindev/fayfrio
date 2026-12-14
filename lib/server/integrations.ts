import "server-only";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { DomainError } from "@/lib/errors";
import { createMockOptimoRoute, createMockSesame } from "@/lib/integrations/mock";
import { createOptimoRouteClient } from "@/lib/integrations/optimoroute";
import { createSesameClient } from "@/lib/integrations/sesame";
import type { OptimoRouteClient, SesameClient } from "@/lib/integrations/types";
import { type Actor, audit } from "@/lib/server/audit";

export type Provider = "OPTIMOROUTE" | "SESAME";
export const PROVIDER_LABELS: Record<Provider, string> = {
  OPTIMOROUTE: "OptimoRoute",
  SESAME: "Sesame HR",
};

export interface CredentialStatus {
  provider: Provider;
  source: "db" | "env" | "none";
  masked: string | null;
  updatedAt: Date | null;
}

const ENV_KEY: Record<Provider, "OPTIMOROUTE_API_KEY" | "SESAME_API_TOKEN"> = {
  OPTIMOROUTE: "OPTIMOROUTE_API_KEY",
  SESAME: "SESAME_API_TOKEN",
};

/** Clave de un proveedor: la guardada (cifrada) en BD tiene prioridad sobre la variable de entorno. */
export async function getCredential(provider: Provider): Promise<string | null> {
  const row = await db().integrationCredential.findUnique({ where: { provider } });
  if (row) return decryptSecret(row.ciphertext, env().ENCRYPTION_KEY);
  return env()[ENV_KEY[provider]] ?? null;
}

export async function getCredentialStatuses(): Promise<CredentialStatus[]> {
  const rows = await db().integrationCredential.findMany();
  return (["OPTIMOROUTE", "SESAME"] as const).map((provider) => {
    const row = rows.find((r) => r.provider === provider);
    if (row)
      return { provider, source: "db", masked: `••••${row.last4}`, updatedAt: row.updatedAt };
    const fromEnv = env()[ENV_KEY[provider]];
    return {
      provider,
      source: fromEnv ? "env" : "none",
      masked: fromEnv ? `••••${fromEnv.slice(-4)}` : null,
      updatedAt: null,
    };
  });
}

export async function saveCredential(
  actor: Actor,
  provider: Provider,
  secret: string | null,
): Promise<void> {
  if (secret === null) {
    await db().integrationCredential.deleteMany({ where: { provider } });
    await audit(db(), actor, [
      {
        action: "integration.credential.delete",
        entity: "IntegrationCredential",
        entityId: provider,
      },
    ]);
    return;
  }
  const value = secret.trim();
  if (value.length < 8 || value.length > 500) throw new DomainError("La clave no parece válida.");
  const data = {
    ciphertext: encryptSecret(value, env().ENCRYPTION_KEY),
    last4: value.slice(-4),
    updatedById: actor.id,
  };
  await db().integrationCredential.upsert({
    where: { provider },
    create: { provider, ...data },
    update: data,
  });
  // Nunca se audita el valor: solo que se cambió.
  await audit(db(), actor, [
    {
      action: "integration.credential.update",
      entity: "IntegrationCredential",
      entityId: provider,
      after: { last4: data.last4 },
    },
  ]);
}

export function integrationsMode(): "mock" | "live" {
  return env().INTEGRATIONS_MODE;
}

/** Clientes de las integraciones según el modo (mock | live). null = sin credenciales. */
export async function getOptimoRouteClient(): Promise<OptimoRouteClient | null> {
  if (integrationsMode() === "mock") {
    const drivers = await db().driver.findMany({
      where: { active: true, optimorouteDriverId: { not: null } },
      include: { defaultTruck: true },
    });
    return createMockOptimoRoute(
      drivers.map((d) => ({
        key: d.optimorouteDriverId!,
        vehicleKey: d.defaultTruck?.optimorouteVehicleId ?? d.defaultTruck?.plate ?? null,
      })),
    );
  }
  const key = await getCredential("OPTIMOROUTE");
  return key ? createOptimoRouteClient(key) : null;
}

export async function getSesameClient(): Promise<SesameClient | null> {
  if (integrationsMode() === "mock") return createMockSesame();
  const token = await getCredential("SESAME");
  return token ? createSesameClient(token, env().SESAME_API_BASE_URL) : null;
}
