import { NextResponse } from "next/server";
import { isValidCronAuth } from "@/lib/cron-auth";
import { hourInMadrid, previousDay, todayInMadrid } from "@/lib/dates";
import { env } from "@/lib/env";
import { isValidIsoDate } from "@/lib/kpi-engine/calendar";
import { syncDay } from "@/lib/server/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Hora (Madrid) de la sincronización nocturna. Vercel Cron va en UTC: se programa a las 00 y 01 UTC
 *  y aquí solo se ejecuta la que cae a las 02:00 de Madrid (invierno u horario de verano). */
const SYNC_HOUR = 2;

async function handle(request: Request) {
  if (!isValidCronAuth(request.headers.get("authorization"), env().CRON_SECRET)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "1";
  if (!force && hourInMadrid() !== SYNC_HOUR) {
    return NextResponse.json({ skipped: true, reason: `Solo a las ${SYNC_HOUR}:00 (Madrid)` });
  }
  const fecha = url.searchParams.get("fecha");
  const today = todayInMadrid();
  const date = fecha && isValidIsoDate(fecha) && fecha < today ? fecha : previousDay(today);
  const results = await syncDay(date, "CRON");
  const failed = results.some((r) => r.status === "ERROR");
  return NextResponse.json({ date, results }, { status: failed ? 502 : 200 });
}

export const GET = handle;
export const POST = handle;
