"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { currentMonth, isValidMonth } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { actorFrom } from "@/lib/server/actor";
import { closeMonth, reopenMonth } from "@/lib/server/months";

const monthSchema = z.string().refine(isValidMonth, "Mes no válido");

export async function closeMonthAction(
  input: unknown,
): Promise<ActionResult<{ drivers: number; totalCents: number }>> {
  return runAction(async () => {
    const user = await authorize({ settlement: ["close"] });
    const month = monthSchema.parse(input);
    if (month > currentMonth()) throw new DomainError("No se puede cerrar un mes futuro.");
    const result = await closeMonth(await actorFrom(user), month);
    revalidatePath("/", "layout");
    return result;
  }, "Mes cerrado");
}

export async function reopenMonthAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ settlement: ["reopen"] });
    const { month, reason } = z
      .object({
        month: monthSchema,
        reason: z.string().trim().min(5, "Mínimo 5 caracteres").max(500),
      })
      .parse(input);
    await reopenMonth(await actorFrom(user), month, reason);
    revalidatePath("/", "layout");
    return null;
  }, "Mes reabierto");
}
