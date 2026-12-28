import { expect, test } from "@playwright/test";
import { expectToast, login } from "./support/auth";
import { E2E_PASSWORD, USERS, todayMadrid } from "./support/env";

test("el jefe de tráfico rellena el parte del día desde el panel", async ({ page }) => {
  await login(page, USERS.traffic, E2E_PASSWORD);
  await expect(page).toHaveURL(/\/hoy/);
  await expect(page.getByRole("heading", { name: "Panel del día" })).toBeVisible();

  // Hoy no hay partes en el seed: abrimos uno distinto en móvil y escritorio. El primer chofer
  // (Chofer Ejemplo 1) queda libre para el E2E de autoevaluación del chofer.
  const index = test.info().project.name === "mobile" ? 2 : 1;
  await page.locator(`a[href^="/partes/"][href$="/${todayMadrid()}"]`).nth(index).click();
  await expect(page).toHaveURL(/\/partes\//);

  await page.getByLabel("Nº de entregas").fill("18");
  await page.getByRole("button", { name: "Resto OK" }).click();
  // Una incidencia en «Aspecto personal».
  await page
    .getByRole("group", { name: "Aspecto personal" })
    .getByRole("button", { name: "Incidencia" })
    .click();
  await page.getByLabel("Nota sobre Aspecto personal").fill("Sin uniforme");

  const save = page.getByRole("button", { name: "Guardar parte" });
  await expect(save).toBeEnabled();
  await save.click();
  await expectToast(page, /guardado/i);

  await page.reload();
  await expect(page.getByLabel("Nº de entregas")).toHaveValue("18");
  await expect(page.getByLabel("Nota sobre Aspecto personal")).toHaveValue("Sin uniforme");
  await expect(page.getByRole("button", { name: "Guardar parte" })).toBeDisabled();
});
