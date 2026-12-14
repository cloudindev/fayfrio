"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { todayInMadrid } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { actorFrom } from "@/lib/server/actor";
import { type SyncResult, syncDay } from "@/lib/server/sync";

export async function syncNowAction(input: unknown): Promise<ActionResult<SyncResult[]>> {
  return runAction(async () => {
    const user = await authorize({ sync: ["run"] });
    const date = z.iso.date().parse(input);
    if (date > todayInMadrid()) throw new DomainError("No se puede sincronizar un día futuro.");
    const results = await syncDay(date, "MANUAL", await actorFrom(user));
    revalidatePath("/", "layout");
    return results;
  });
}
