import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

/** Roles de la aplicación. Se guardan como texto en `user.role`. */
export const ROLES = ["ADMIN", "TRAFFIC_MANAGER", "DRIVER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrador",
  TRAFFIC_MANAGER: "Jefe de tráfico",
  DRIVER: "Chofer",
};

/**
 * Permisos de la app. Los de `user`/`session` vienen del plugin admin de Better Auth;
 * el resto son propios. Se comprueban SIEMPRE en servidor (middleware + cada acción).
 */
export const statements = {
  ...defaultStatements,
  config: ["read", "update"],
  driver: ["read", "create", "update"],
  truck: ["read", "create", "update"],
  dailyRecord: ["read", "update"],
  monthlySheet: ["read"],
  adjustment: ["create", "update", "delete"],
  settlement: ["read", "close", "reopen", "export"],
  sync: ["read", "run"],
  audit: ["read", "export"],
  /** Datos propios del chofer: consultar su mes y rellenar su propio parte. */
  ownData: ["read", "update"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  ADMIN: ac.newRole({
    ...adminAc.statements,
    // Sin suplantación ni borrado: rompen la trazabilidad de la auditoría.
    user: ["create", "list", "set-role", "ban", "set-password", "get", "update"],
    config: ["read", "update"],
    driver: ["read", "create", "update"],
    truck: ["read", "create", "update"],
    dailyRecord: ["read", "update"],
    monthlySheet: ["read"],
    adjustment: ["create", "update", "delete"],
    settlement: ["read", "close", "reopen", "export"],
    sync: ["read", "run"],
    audit: ["read", "export"],
    ownData: ["read"],
  }),
  TRAFFIC_MANAGER: ac.newRole({
    driver: ["read"],
    truck: ["read"],
    dailyRecord: ["read", "update"],
    monthlySheet: ["read"],
    settlement: ["read"],
    sync: ["read", "run"],
  }),
  DRIVER: ac.newRole({
    // El parte propio solo se puede editar si está activada la autoevaluación (Opciones).
    ownData: ["read", "update"],
  }),
} satisfies Record<Role, unknown>;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
