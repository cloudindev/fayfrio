import { Download, ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { AUDIT_ENTITIES, auditFilterSchema, listAudit } from "@/lib/server/audit-query";

export const metadata: Metadata = { title: "Auditoría" };

function short(value: unknown): string {
  if (value === null || value === undefined) return "—";
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePagePermission({ audit: ["read"] });
  const raw = await searchParams;
  const filter = auditFilterSchema.parse(raw);
  const { rows, total, page, pages } = await listAudit(filter);
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filter, ...extra }))
      if (v !== undefined && v !== "") p.set(k, String(v));
    return p.toString();
  };

  return (
    <>
      <PageHeader
        title="Auditoría"
        description={`${total} registro(s). Cada cambio manual o de configuración queda registrado con su valor anterior y nuevo.`}
        actions={
          can(user, { audit: ["export"] }) && (
            <Button asChild variant="outline">
              <a href={`/api/audit/export?${qs({ pagina: undefined })}`}>
                <Download aria-hidden /> Exportar CSV
              </a>
            </Button>
          )
        }
      />
      <form
        className="mb-4 grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-2 lg:grid-cols-6"
        method="get"
      >
        <label className="grid gap-1 text-sm">
          Entidad
          <select
            name="entidad"
            defaultValue={filter.entidad ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-2"
          >
            <option value="">Todas</option>
            {AUDIT_ENTITIES.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Acción
          <Input name="accion" defaultValue={filter.accion ?? ""} placeholder="p. ej. daily" />
        </label>
        <label className="grid gap-1 text-sm">
          Usuario
          <Input name="usuario" defaultValue={filter.usuario ?? ""} placeholder="email" />
        </label>
        <label className="grid gap-1 text-sm">
          Desde
          <Input type="date" name="desde" defaultValue={filter.desde ?? ""} />
        </label>
        <label className="grid gap-1 text-sm">
          Hasta
          <Input type="date" name="hasta" defaultValue={filter.hasta ?? ""} />
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit" className="flex-1">
            Filtrar
          </Button>
          <Button asChild variant="ghost">
            <Link href="/auditoria">Limpiar</Link>
          </Button>
        </div>
      </form>
      {rows.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="Sin registros"
          description="No hay cambios que coincidan con el filtro."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Acción</TableHead>
                <TableHead>Entidad</TableHead>
                <TableHead>Antes</TableHead>
                <TableHead>Después</TableHead>
                <TableHead>Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="align-top">
                  <TableCell className="text-xs whitespace-nowrap tabular-nums">
                    {formatDateTime(r.createdAt)}
                  </TableCell>
                  <TableCell className="text-xs">{r.userEmail ?? "sistema"}</TableCell>
                  <TableCell className="font-mono text-xs">{r.action}</TableCell>
                  <TableCell className="text-xs">
                    {r.entity}
                    {r.field && <span className="block text-muted-foreground">{r.field}</span>}
                  </TableCell>
                  <TableCell className="max-w-56 font-mono text-xs break-all whitespace-normal text-muted-foreground">
                    {short(r.before)}
                  </TableCell>
                  <TableCell className="max-w-56 font-mono text-xs break-all whitespace-normal">
                    {short(r.after)}
                  </TableCell>
                  <TableCell className="max-w-48 text-xs whitespace-normal">
                    {r.reason ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Paginación" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`?${qs({ pagina: page - 1 })}`}>Anterior</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`?${qs({ pagina: page + 1 })}`}>Siguiente</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
