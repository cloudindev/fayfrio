import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { type Actor, audit } from "@/lib/server/audit";

export const featureFlagsSchema = z.object({
  /** Vista "Mi mes" para choferes (solo lectura, desde el móvil). */
  driverPortalEnabled: z.boolean(),
  /** El chofer rellena su propio parte (hasta que lo revise la oficina). Requiere la vista. */
  driverSelfReportEnabled: z.boolean(),
  /** Minutos de servicio que se suman a la última entrega para estimar el fin planificado. */
  plannedEndServiceMinutes: z.number().int().min(0).max(240),
});
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

const DEFAULT_FLAGS: FeatureFlags = {
  driverPortalEnabled: false,
  driverSelfReportEnabled: false,
  plannedEndServiceMinutes: 15,
};
const KEY = "features";

export async function getFeatureFlags(): Promise<FeatureFlags> {
  const row = await db().appSetting.findUnique({ where: { key: KEY } });
  const parsed = featureFlagsSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_FLAGS, ...(parsed.success ? parsed.data : {}) };
}

export async function setFeatureFlags(actor: Actor, input: FeatureFlags): Promise<FeatureFlags> {
  const value = featureFlagsSchema.parse(input);
  const before = await getFeatureFlags();
  await db().$transaction(async (tx) => {
    await tx.appSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value, updatedById: actor.id },
      update: { value, updatedById: actor.id },
    });
    await audit(tx, actor, [
      { action: "settings.update", entity: "AppSetting", entityId: KEY, before, after: value },
    ]);
  });
  return value;
}
