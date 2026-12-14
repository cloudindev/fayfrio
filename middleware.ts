import { getCookieCache, getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Filtro optimista de rutas (edge). La comprobación real de sesión y permisos se hace SIEMPRE en
 * servidor: layouts, páginas, Server Actions y route handlers (lib/auth/session.ts).
 */
const PUBLIC = ["/login", "/api/auth", "/api/health", "/api/cron", "/sin-permiso"];
/** Solo administradores. */
const ADMIN_ONLY = ["/configuracion", "/auditoria"];
/** Personal de oficina (admin y jefe de tráfico). */
const STAFF = [
  "/hoy",
  "/partes",
  "/choferes",
  "/liquidaciones",
  "/sincronizaciones",
  ...ADMIN_ONLY,
];

const matches = (pathname: string, prefixes: string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (matches(pathname, PUBLIC)) return NextResponse.next();

  if (!getSessionCookie(request)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const cache = await getCookieCache(request, {
    secret: process.env.BETTER_AUTH_SECRET,
    isSecure: process.env.NODE_ENV === "production",
  });
  const user = cache?.user as
    { role?: string | null; twoFactorEnabled?: boolean | null } | undefined;
  if (!user || pathname.startsWith("/api/")) return NextResponse.next();

  if (user.role === "ADMIN" && !user.twoFactorEnabled && !pathname.startsWith("/cuenta")) {
    return NextResponse.redirect(new URL("/cuenta/seguridad", request.url));
  }
  if (user.role === "DRIVER" && matches(pathname, STAFF)) {
    return NextResponse.redirect(new URL("/mi-mes", request.url));
  }
  if (user.role === "TRAFFIC_MANAGER" && matches(pathname, ADMIN_ONLY)) {
    return NextResponse.redirect(new URL("/sin-permiso", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand/|robots.txt|favicon.ico).*)"],
};
