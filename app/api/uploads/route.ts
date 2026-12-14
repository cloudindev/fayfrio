import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth/session";
import { todayInMadrid } from "@/lib/dates";
import { ForbiddenError } from "@/lib/errors";
import { MAX_PHOTO_BYTES, getStorage, newPhotoKey, sniffImage } from "@/lib/storage";
import { isSameOrigin } from "@/lib/server/request";

export const dynamic = "force-dynamic";

/** Sube una foto de incidencia. Devuelve la clave para guardarla en el parte. */
export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  try {
    await authorize({ dailyRecord: ["update"] });
  } catch (e) {
    if (e instanceof ForbiddenError)
      return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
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
