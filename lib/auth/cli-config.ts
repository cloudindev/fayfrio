// Solo para la CLI de Better Auth (`pnpm dlx auth@<versión> generate --config lib/auth/cli-config.ts --output prisma/schema.prisma`): misma configuración de esquema que lib/auth/server.ts
// pero sin `server-only`, para poder generar los modelos de Prisma desde la CLI.
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, twoFactor } from "better-auth/plugins";
import { ac, roles } from "./roles";

export const auth = betterAuth({
  database: prismaAdapter({} as never, { provider: "postgresql" }),
  telemetry: { enabled: false },
  emailAndPassword: { enabled: true, disableSignUp: true },
  rateLimit: { enabled: true, storage: "database" },
  plugins: [admin({ ac, roles, adminRoles: ["ADMIN"], defaultRole: "DRIVER" }), twoFactor()],
});
