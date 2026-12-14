import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runAction } from "@/lib/actions";
import { DomainError, ForbiddenError } from "@/lib/errors";

describe("runAction", () => {
  it("devuelve los datos y el mensaje", async () => {
    expect(await runAction(async () => 42, "Guardado")).toEqual({
      ok: true,
      data: 42,
      message: "Guardado",
    });
    expect(await runAction(async () => 1)).toEqual({ ok: true, data: 1 });
  });

  it("traduce errores de permiso, negocio y validación", async () => {
    expect(
      await runAction(async () => {
        throw new ForbiddenError();
      }),
    ).toEqual({ ok: false, error: "No tienes permiso para hacer esto." });
    expect(
      await runAction(async () => {
        throw new DomainError("El mes está cerrado.");
      }),
    ).toEqual({ ok: false, error: "El mes está cerrado." });
    const r = await runAction(async () =>
      z.object({ n: z.number({ error: "Número obligatorio" }) }).parse({}),
    );
    expect(r).toEqual({
      ok: false,
      error: "Revisa los datos del formulario.",
      fieldErrors: { n: "Número obligatorio" },
    });
  });

  it("oculta los errores inesperados", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await runAction(async () => {
        throw new Error("boom");
      }),
    ).toEqual({ ok: false, error: "Ha ocurrido un error inesperado. Inténtalo de nuevo." });
    spy.mockRestore();
  });
});
