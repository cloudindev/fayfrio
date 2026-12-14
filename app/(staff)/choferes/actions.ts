"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { actorFrom } from "@/lib/server/actor";
import { createAdjustment, deleteAdjustment, settleMaterial } from "@/lib/server/adjustments";

export async function createAdjustmentAction(
  input: unknown,
): Promise<ActionResult<{ months: string[] }>> {
  return runAction(async () => {
    const user = await authorize({ adjustment: ["create"] });
    const result = await createAdjustment(await actorFrom(user), input);
    revalidatePath("/choferes", "layout");
    revalidatePath("/liquidaciones", "layout");
    return result;
  }, "Ajuste añadido");
}

export async function deleteAdjustmentAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ adjustment: ["delete"] });
    const { id, reason } = z
      .object({ id: z.string().min(1), reason: z.string().trim().max(500).nullable() })
      .parse(input);
    await deleteAdjustment(await actorFrom(user), id, reason);
    revalidatePath("/choferes", "layout");
    revalidatePath("/liquidaciones", "layout");
    return null;
  }, "Ajuste eliminado");
}

export async function settleMaterialAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ adjustment: ["update"] });
    const { id, settledAt } = z
      .object({ id: z.string().min(1), settledAt: z.iso.date() })
      .parse(input);
    await settleMaterial(await actorFrom(user), id, settledAt);
    revalidatePath("/choferes", "layout");
    revalidatePath("/liquidaciones", "layout");
    return null;
  }, "Deterioro marcado como abonado");
}
