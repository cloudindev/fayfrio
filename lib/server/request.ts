import "server-only";
import { env } from "@/lib/env";

/** Protección CSRF para route handlers que modifican datos: el Origin debe ser el de la app. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return origin === new URL(env().APP_URL).origin || origin === new URL(request.url).origin;
}
