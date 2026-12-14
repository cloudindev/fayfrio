import { ZodError } from "zod";
import { DomainError, ForbiddenError } from "@/lib/errors";

export type ActionResult<T = null> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Ejecuta una Server Action y traduce los errores a un resultado para la UI.
 * Los errores inesperados se registran y se muestra un mensaje genérico.
 */
export async function runAction<T>(
  fn: () => Promise<T>,
  message?: string,
): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return message === undefined ? { ok: true, data } : { ok: true, data, message };
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof DomainError) {
      return { ok: false, error: error.message };
    }
    if (error instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".");
        fieldErrors[key] ??= issue.message;
      }
      return { ok: false, error: "Revisa los datos del formulario.", fieldErrors };
    }
    console.error("[action] error inesperado", error);
    return { ok: false, error: "Ha ocurrido un error inesperado. Inténtalo de nuevo." };
  }
}
