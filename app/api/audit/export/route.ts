import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { needsTwoFactorSetup } from "@/lib/auth/permissions";
import { toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { auditFilterSchema, auditWhere } from "@/lib/server/audit-query";

export const dynamic = "force-dynamic";
const MAX_ROWS = 50_000;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (needsTwoFactorSetup(user) || !can(user, { audit: ["export"] })) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const filter = auditFilterSchema.parse(params);
  const rows = await db().auditLog.findMany({
    where: auditWhere(filter),
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });
  const csv = toCsv(
    ["Fecha", "Usuario", "Acción", "Entidad", "ID", "Campo", "Antes", "Después", "Motivo", "IP"],
    rows.map((r) => [
      formatDateTime(r.createdAt),
      r.userEmail,
      r.action,
      r.entity,
      r.entityId,
      r.field,
      r.before,
      r.after,
      r.reason,
      r.ip,
    ]),
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="auditoria-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
