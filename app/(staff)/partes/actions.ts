"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { dbDateToIso } from "@/lib/dates";
import { actorFrom } from "@/lib/server/actor";
import { saveDailyReport } from "@/lib/server/daily";

export async function saveDailyReportAction(
  input: unknown,
): Promise<ActionResult<{ status: string }>> {
  return runAction(async () => {
    const user = await authorize({ dailyRecord: ["update"] });
    const saved = await saveDailyReport(await actorFrom(user), input);
    const date = dbDateToIso(saved.date);
    revalidatePath("/hoy");
    revalidatePath(`/partes/${saved.driverId}/${date}`);
    revalidatePath(`/choferes/${saved.driverId}/${date.slice(0, 7)}`);
    return { status: saved.status };
  }, "Parte guardado");
}
