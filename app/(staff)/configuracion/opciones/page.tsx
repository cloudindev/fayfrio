import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { FlagsForm } from "@/components/config/flags-form";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { getFeatureFlags } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Opciones" };

export default async function OptionsPage() {
  const user = await requirePagePermission({ config: ["read"] });
  const flags = await getFeatureFlags();
  return (
    <>
      <PageHeader
        title="Opciones"
        description="Interruptores de funcionalidades pendientes de decisión por FayFrio."
      />
      <FlagsForm initial={flags} readOnly={!can(user, { config: ["update"] })} />
    </>
  );
}
