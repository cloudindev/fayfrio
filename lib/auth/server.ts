import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ac, roles } from "@/lib/auth/roles";

function createAuth() {
  const e = env();
  const isProd = e.NODE_ENV === "production";

  return betterAuth({
    appName: "FayFrio KPI",
    baseURL: e.BETTER_AUTH_URL.replace(/\/+$/, ""),
    secret: e.BETTER_AUTH_SECRET,
    // Solo el origen (sin ruta ni barra final), que es lo que envía el navegador en `Origin`.
    trustedOrigins: [new URL(e.APP_URL).origin],
    database: prismaAdapter(db(), { provider: "postgresql" }),
    // Sin telemetría de Better Auth.
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      // App privada: las cuentas las crea un administrador.
      disableSignUp: true,
      minPasswordLength: 10,
    },
    user: {
      additionalFields: {
        // Chofer vinculado (rol DRIVER). Solo lo asigna un admin desde el servidor.
        driverId: { type: "string", required: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 días
      updateAge: 60 * 60 * 24, // renueva una vez al día
      // Caché firmada en cookie (5 min) solo para el filtro optimista del middleware.
      // Las páginas y acciones consultan siempre la BD (disableCookieCache).
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    rateLimit: {
      // Solo los E2E (servidor de desarrollo) pueden desactivarlo; en producción siempre está activo.
      enabled: !(
        process.env.NODE_ENV !== "production" && process.env.E2E_DISABLE_RATE_LIMIT === "1"
      ),
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: isProd,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
      },
    },
    plugins: [
      admin({
        ac,
        roles,
        adminRoles: ["ADMIN"],
        defaultRole: "DRIVER",
      }),
      twoFactor({
        issuer: "FayFrio KPI",
      }),
      // Debe ir el último: propaga las cookies en Server Actions.
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { auth?: Auth };

/** Instancia de Better Auth (perezosa: no se crea hasta la primera petición). */
export function auth(): Auth {
  if (!globalForAuth.auth) {
    globalForAuth.auth = createAuth();
  }
  return globalForAuth.auth;
}
