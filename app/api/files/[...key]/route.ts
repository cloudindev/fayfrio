import { NextResponse } from "next/server";
import { can } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";
import { PHOTO_KEY_RE } from "@/lib/validation/daily";

export const dynamic = "force-dynamic";

/** Sirve una foto con control de permisos (el bucket nunca es público). */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("No autenticado", { status: 401 });
  const key = (await params).key.join("/");
  if (!PHOTO_KEY_RE.test(key)) return new NextResponse("No encontrado", { status: 404 });

  if (!can(user, { dailyRecord: ["read"] })) {
    // Un chofer solo ve las fotos de sus propios partes.
    const own = user.driverId
      ? await db().manualKpiEntry.findFirst({
          where: { photoKey: key, dailyRecord: { driverId: user.driverId } },
        })
      : null;
    if (!own) return new NextResponse("No encontrado", { status: 404 });
  }
  const file = await getStorage()?.get(key);
  if (!file) return new NextResponse("No encontrado", { status: 404 });
  return new NextResponse(new Uint8Array(file.body), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
