import type { statements } from "@/lib/auth/roles";
import { type Role, roles } from "@/lib/auth/roles";

/** p. ej. { config: ["update"] } */
export type Permission = {
  [K in keyof typeof statements]?: Array<(typeof statements)[K][number]>;
};

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  driverId: string | null;
  twoFactorEnabled: boolean;
}

/** Comprueba un permiso con el control de acceso de Better Auth (todas las acciones pedidas). */
export function can(user: Pick<SessionUser, "role">, permission: Permission): boolean {
  const role = roles[user.role] as { authorize: (p: Permission) => { success: boolean } };
  return role.authorize(permission).success;
}

/** Los administradores deben tener 2FA activo para usar la app. */
export function needsTwoFactorSetup(user: Pick<SessionUser, "role" | "twoFactorEnabled">): boolean {
  return user.role === "ADMIN" && !user.twoFactorEnabled;
}

/** Página de inicio según el rol. */
export function homePathFor(user: Pick<SessionUser, "role" | "twoFactorEnabled">): string {
  if (needsTwoFactorSetup(user)) return "/cuenta/seguridad";
  return user.role === "DRIVER" ? "/mi-mes" : "/hoy";
}
