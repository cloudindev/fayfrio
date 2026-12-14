"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, runAction } from "@/lib/actions";
import { authorize } from "@/lib/auth/session";
import { DomainError } from "@/lib/errors";
import { IntegrationError } from "@/lib/integrations/http";
import type { SesameEmployee } from "@/lib/integrations/types";
import { actorFrom } from "@/lib/server/actor";
import { getOptimoRouteClient, getSesameClient, saveCredential } from "@/lib/server/integrations";

const provider = z.enum(["OPTIMOROUTE", "SESAME"]);

export async function saveCredentialAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await authorize({ config: ["update"] });
    const { provider: p, secret } = z
      .object({ provider, secret: z.string().max(500).nullable() })
      .parse(input);
    await saveCredential(await actorFrom(user), p, secret);
    revalidatePath("/configuracion/integraciones");
    return null;
  }, "Clave guardada");
}

/** Prueba la conexión con la clave guardada; los errores del proveedor se muestran tal cual. */
export async function testConnectionAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    await authorize({ config: ["update"] });
    const p = provider.parse(input);
    const client = p === "OPTIMOROUTE" ? await getOptimoRouteClient() : await getSesameClient();
    if (!client) throw new DomainError("No hay clave configurada.");
    try {
      await client.ping();
    } catch (e) {
      if (e instanceof IntegrationError) throw new DomainError(e.message);
      throw e;
    }
    return null;
  }, "Conexión correcta");
}

export async function listSesameEmployeesAction(): Promise<ActionResult<SesameEmployee[]>> {
  return runAction(async () => {
    await authorize({ config: ["update"] });
    const client = await getSesameClient();
    if (!client) throw new DomainError("No hay token de Sesame configurado.");
    try {
      return await client.listEmployees();
    } catch (e) {
      if (e instanceof IntegrationError) throw new DomainError(e.message);
      throw e;
    }
  });
}
