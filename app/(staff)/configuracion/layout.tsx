import { requirePagePermission } from "@/lib/auth/session";
import { ConfigNav } from "@/components/config/config-nav";

export default async function ConfigLayout({ children }: { children: React.ReactNode }) {
  await requirePagePermission({ config: ["read"] });
  return (
    <>
      <ConfigNav />
      {children}
    </>
  );
}
