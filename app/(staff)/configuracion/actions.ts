"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { isValidMonth } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { actorFrom } from "@/lib/server/actor";
import { saveDriver, saveTruck } from "@/lib/server/catalog";
import { saveConfigVersion } from "@/lib/server/kpi-config";
import { isMonthClosed } from "@/lib/server/periods";
import { setFeatureFlags } from "@/lib/server/settings";
import { createUser, resetUserPassword, setUserActive, updateUser } from "@/lib/server/users";

const configInput = z.object({
  effectiveMonth: z.string().refine(isValidMonth, "Mes no válido"),
  note: z.string().trim().max(500).nullable(),
  values: z.unknown(),
});

export async function saveConfigAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ config: ["update"] });
    const { effectiveMonth, note, values } = configInput.parse(input);
    if (await isMonthClosed(effectiveMonth)) {
      throw new DomainError(
        `${effectiveMonth} está cerrado: la nueva configuración debe entrar en vigor en un mes abierto.`,
      );
    }
    try {
      await saveConfigVersion(await actorFrom(user), { effectiveMonth, note, values });
    } catch (e) {
      // Prefija los errores de validación para que la UI los asocie al campo.
      if (e instanceof z.ZodError) {
        throw new z.ZodError(e.issues.map((i) => ({ ...i, path: ["values", ...i.path] })));
      }
      throw e;
    }
    revalidatePath("/", "layout");
    return null;
  }, "Configuración guardada");
}

export async function saveDriverAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ driver: ["update"] });
    await saveDriver(await actorFrom(user), input);
    revalidatePath("/", "layout");
    return null;
  }, "Chofer guardado");
}

export async function saveTruckAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ truck: ["update"] });
    await saveTruck(await actorFrom(user), input);
    revalidatePath("/", "layout");
    return null;
  }, "Camión guardado");
}

export async function createUserAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ user: ["create"] });
    await createUser(await actorFrom(user), input);
    revalidatePath("/configuracion/usuarios");
    return null;
  }, "Usuario creado");
}

export async function updateUserAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ user: ["set-role"] });
    await updateUser(await actorFrom(user), input);
    revalidatePath("/configuracion/usuarios");
    return null;
  }, "Usuario actualizado");
}

export async function setUserActiveAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ user: ["ban"] });
    const { userId, active } = z
      .object({ userId: z.string().min(1), active: z.boolean() })
      .parse(input);
    await setUserActive(await actorFrom(user), userId, active);
    revalidatePath("/configuracion/usuarios");
    return null;
  }, "Usuario actualizado");
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ user: ["set-password"] });
    const { userId, password } = z
      .object({
        userId: z.string().min(1),
        password: z.string().min(10, "Mínimo 10 caracteres").max(128),
      })
      .parse(input);
    await resetUserPassword(await actorFrom(user), userId, password);
    return null;
  }, "Contraseña cambiada");
}

export async function saveFlagsAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ config: ["update"] });
    await setFeatureFlags(await actorFrom(user), input as never);
    revalidatePath("/", "layout");
    return null;
  }, "Opciones guardadas");
}
