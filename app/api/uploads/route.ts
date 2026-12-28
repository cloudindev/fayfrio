import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { todayInMadrid } from "@/lib/dates";
import { MAX_PHOTO_BYTES, getStorage, newPhotoKey, sniffImage } from "@/lib/storage";
import { isSameOrigin } from "@/lib/server/request";
import { getFeatureFlags } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

/** Sube una foto de incidencia. Devuelve la clave para guardarla en el parte. */
export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  // Oficina, o chofer vinculado con la autoevaluación activada (sube fotos a su propio parte).
  let allowed = can(user, { dailyRecord: ["update"] });
  if (!allowed && user.role === "DRIVER" && user.driverId && can(user, { ownData: ["update"] })) {
    const flags = await getFeatureFlags();
    allowed = flags.driverPortalEnabled && flags.driverSelfReportEnabled;
  }
  if (!allowed) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const storage = getStorage();
  if (!storage) {
    return NextResponse.json(
      { error: "El almacenamiento de fotos no está configurado." },
      { status: 503 },
    );
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return NextResponse.json({ error: "Falta la foto." }, { status: 400 });
  if (file.size > MAX_PHOTO_BYTES)
    return NextResponse.json({ error: "La foto no puede pasar de 8 MB." }, { status: 413 });
  const body = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(body);
  if (!ext)
    return NextResponse.json({ error: "Formato no admitido (JPG, PNG o WebP)." }, { status: 415 });
  const key = newPhotoKey(todayInMadrid().slice(0, 7), ext);
  await storage.put(key, body, file.type || `image/${ext}`);
  return NextResponse.json({ key });
}
