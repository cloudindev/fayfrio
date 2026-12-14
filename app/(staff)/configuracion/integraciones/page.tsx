import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { IntegrationsPanel } from "@/components/config/integrations-panel";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { getCredentialStatuses, integrationsMode } from "@/lib/server/integrations";

export const metadata: Metadata = { title: "Integraciones" };

export default async function IntegrationsPage() {
  const user = await requirePagePermission({ config: ["read"] });
  const statuses = await getCredentialStatuses();
  return (
    <>
      <PageHeader
        title="Integraciones"
        description="Las claves se guardan cifradas (AES-256-GCM) y nunca se muestran completas. Si no hay clave guardada se usa la variable de entorno."
      />
      <IntegrationsPanel
        mode={integrationsMode()}
        canEdit={can(user, { config: ["update"] })}
        statuses={statuses.map((s) => ({ ...s, updatedAt: s.updatedAt?.toISOString() ?? null }))}
      />
    </>
  );
}
