/** Solo rutas internas ("/algo"), nunca "//dominio" ni URLs absolutas. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\"))
    return null;
  return value;
}
