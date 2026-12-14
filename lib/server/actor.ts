import "server-only";
import type { SessionUser } from "@/lib/auth/permissions";
import { clientIp } from "@/lib/auth/session";
import type { Actor } from "@/lib/server/audit";

export async function actorFrom(user: SessionUser): Promise<Actor> {
  return { id: user.id, email: user.email, ip: await clientIp() };
}
