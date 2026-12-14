import { NextResponse } from "next/server";
import { can, needsTwoFactorSetup } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { isValidMonth } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { loadSettlementExport } from "@/lib/export/data";
import { buildSettlementPdf } from "@/lib/export/pdf";
import { buildSettlementWorkbook } from "@/lib/export/xlsx";
import { actorFrom } from "@/lib/server/actor";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FORMATS = {
  xlsx: {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    build: buildSettlementWorkbook,
  },
  pdf: { type: "application/pdf", build: buildSettlementPdf },
} as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ mes: string; formato: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (needsTwoFactorSetup(user) || !can(user, { settlement: ["export"] })) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }
  const { mes, formato } = await params;
  if (!isValidMonth(mes) || !(formato in FORMATS))
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const fmt = FORMATS[formato as keyof typeof FORMATS];
  try {
    const data = await loadSettlementExport(mes);
    const file = await fmt.build(data);
    await audit(db(), await actorFrom(user), [
      {
        action: "settlement.export",
        entity: "MonthlyPeriod",
        entityId: mes,
        after: { format: formato },
      },
    ]);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": fmt.type,
        "Content-Disposition": `attachment; filename="liquidacion-fayfrio-${mes}.${formato}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof DomainError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
