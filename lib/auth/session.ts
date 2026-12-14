import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth/server";
import { isRole } from "@/lib/auth/roles";
import {
  type Permission,
  type SessionUser,
  can,
  homePathFor,
  needsTwoFactorSetup,
} from "@/lib/auth/permissions";
import { ForbiddenError } from "@/lib/errors";

/** Usuario de la petición actual, leído de la BD (sin caché de cookie). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth().api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const u = session.user as typeof session.user & {
    role?: string | null;
    banned?: boolean | null;
    driverId?: string | null;
    twoFactorEnabled?: boolean | null;
  };
  if (u.banned || !isRole(u.role)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    driverId: u.driverId ?? null,
    twoFactorEnabled: u.twoFactorEnabled ?? false,
  };
});

/** Para páginas: exige sesión (y 2FA si es admin) o redirige. */
export async function requireUser(
  options: { allowMissing2fa?: boolean } = {},
): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!options.allowMissing2fa && needsTwoFactorSetup(user)) redirect("/cuenta/seguridad");
  return user;
}

/** Para páginas: exige un permiso o redirige a la página de inicio del rol. */
export async function requirePagePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user, permission))
    redirect(`/sin-permiso?desde=${encodeURIComponent(homePathFor(user))}`);
  return user;
}

/** Para Server Actions y route handlers: exige un permiso o lanza ForbiddenError. */
export async function authorize(permission: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ForbiddenError("Tu sesión ha caducado. Vuelve a entrar.");
  if (needsTwoFactorSetup(user)) {
    throw new ForbiddenError("Activa la verificación en dos pasos antes de continuar.");
  }
  if (!can(user, permission)) throw new ForbiddenError();
  return user;
}

/** IP del cliente (para la auditoría). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
}
