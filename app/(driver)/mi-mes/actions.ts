"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { dbDateToIso } from "@/lib/dates";
import { ForbiddenError } from "@/lib/errors";
import { actorFrom } from "@/lib/server/actor";
import { saveOwnDailyReport } from "@/lib/server/daily";

/** El chofer guarda su propio parte. El chofer sale de la sesión, nunca del formulario. */
export async function saveOwnDailyReportAction(
  input: unknown,
): Promise<ActionResult<{ status: string }>> {
  return runAction(async () => {
    const user = await authorize({ ownData: ["update"] });
    if (user.role !== "DRIVER" || !user.driverId) {
      throw new ForbiddenError("Tu usuario no está vinculado a ninguna ficha de chofer.");
    }
    const saved = await saveOwnDailyReport(await actorFrom(user), user.driverId, input);
    const date = dbDateToIso(saved.date);
    revalidatePath("/mi-mes");
    revalidatePath(`/mi-mes/parte/${date}`);
    revalidatePath("/hoy");
    revalidatePath(`/partes/${saved.driverId}/${date}`);
    revalidatePath(`/choferes/${saved.driverId}/${date.slice(0, 7)}`);
    return { status: saved.status };
  }, "Parte guardado");
}
