import { createHash, timingSafeEqual } from "node:crypto";

/** Compara "Bearer <secreto>" en tiempo constante (hash previo para igualar longitudes). */
export function isValidCronAuth(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ") || secret.length < 32) return false;
  const a = createHash("sha256").update(header.slice(7)).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}
