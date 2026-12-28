import { readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { expectToast, login, switchOn } from "./support/auth";
import { ADMIN_STATE, E2E_PASSWORD, USERS, previousMonth } from "./support/env";

test.use({ storageState: ADMIN_STATE });

test("el administrador cierra el mes, exporta Excel y PDF y lo reabre con motivo", async ({
  page,
}) => {
  const month = previousMonth();
  await page.goto(`/liquidaciones/${month}`);
  await expect(page.getByText("Total provisional")).toBeVisible();

  await page.getByRole("button", { name: "Cerrar mes" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar mes" }).click();
  await expectToast(page, /Mes cerrado/);
  await expect(page.getByText("Cerrado", { exact: true })).toBeVisible();
  await expect(page.getByText("Total liquidado")).toBeVisible();

  for (const [name, ext, magic] of [
    ["Excel", "xlsx", "PK"],
    ["PDF", "pdf", "%PDF"],
  ] as const) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`liquidacion-fayfrio-${month}.${ext}`);
    const path = await download.path();
    expect(statSync(path).size).toBeGreaterThan(1000);
    expect(readFileSync(path).subarray(0, magic.length).toString()).toBe(magic);
  }

  // Un mes cerrado no se puede editar.
  await page.getByRole("link", { name: /Chofer Ejemplo 1/ }).click();
  await expect(page.getByText("Mes cerrado")).toBeVisible();
  await expect(page.getByRole("button", { name: "Añadir" })).toHaveCount(0);

  await page.goto(`/liquidaciones/${month}`);
  await page.getByRole("button", { name: "Reabrir" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "Reabrir mes" })).toBeDisabled();
  await dialog.getByLabel("Motivo (obligatorio)").fill("Corrección de un parte (E2E)");
  await dialog.getByRole("button", { name: "Reabrir mes" }).click();
  await expectToast(page, /reabierto/i);
  await expect(page.getByText("Motivo: Corrección de un parte (E2E)")).toBeVisible();

  // Todo queda en la auditoría.
  await page.goto("/auditoria?entidad=MonthlyPeriod");
  await expect(page.getByText("month.reopen")).toBeVisible();
  await expect(page.getByText("month.close")).toBeVisible();
});

test("el administrador cambia un importe sin tocar código y el chofer ve su mes", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/configuracion/opciones");
  await switchOn(page, "Vista «Mi mes» para choferes");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expectToast(page, /Opciones guardadas/);

  await page.goto("/configuracion");
  await page.getByLabel("Oriente").fill("120,00");
  await page.getByLabel("Motivo del cambio").fill("Subida zona Oriente (E2E)");
  await page.getByRole("button", { name: "Guardar versión" }).click();
  await expectToast(page, /Configuración guardada/);

  // Contexto limpio: sin la sesión del administrador de test.use().
  const driver = await browser.newContext({
    baseURL,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    storageState: { cookies: [], origins: [] },
  });
  const p = await driver.newPage();
  await login(p, USERS.driver, E2E_PASSWORD);
  await expect(p).toHaveURL(/\/mi-mes/);
  await expect(p.getByText("Liquidación del mes")).toBeVisible();
  await expect(p.getByText("Chofer Ejemplo 1").first()).toBeVisible();
  await driver.close();
});
