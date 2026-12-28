import { expect, test } from "@playwright/test";
import { expectToast, login, switchOn } from "./support/auth";
import { ADMIN_STATE, E2E_PASSWORD, USERS, todayMadrid } from "./support/env";

test.use({ storageState: ADMIN_STATE });

test("el chofer rellena su propio parte y queda bloqueado cuando lo revisa la oficina", async ({
  page,
  browser,
  baseURL,
}) => {
  const today = todayMadrid();

  // El administrador activa la vista «Mi mes» y la autoevaluación.
  await page.goto("/configuracion/opciones");
  await switchOn(page, "Vista «Mi mes» para choferes");
  await switchOn(page, "Los choferes rellenan su propio parte");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expectToast(page, /Opciones guardadas/);

  // El chofer (Chofer Ejemplo 1) rellena su parte de hoy desde el móvil.
  const ctx = await browser.newContext({
    baseURL,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    viewport: { width: 375, height: 812 },
    storageState: { cookies: [], origins: [] },
  });
  const p = await ctx.newPage();
  await login(p, USERS.driver, E2E_PASSWORD);
  await expect(p).toHaveURL(/\/mi-mes/);
  await p.getByRole("link", { name: "Rellenar mi parte de hoy" }).click();
  await expect(p).toHaveURL(new RegExp(`/mi-mes/parte/${today}$`));
  await expect(p.getByRole("heading", { name: "Chofer Ejemplo 1" })).toBeVisible();

  await p.getByLabel("Nº de entregas").fill("20");
  await p.getByRole("button", { name: "Resto OK" }).click();
  await p.getByRole("button", { name: "Guardar parte" }).click();
  await expectToast(p, /guardado/i);
  await expect(p.getByText("Rellenado por ti, pendiente de revisar")).toBeVisible();

  // No puede abrir partes de la oficina ni días futuros.
  await p.goto(`/partes/cualquiera/${today}`);
  await expect(p).toHaveURL(/\/mi-mes/);
  // (Con loading.tsx la respuesta ya ha empezado: Next muestra la página 404 con estado 200.)
  await p.goto("/mi-mes/parte/2999-01-01");
  await expect(p.getByText("Página no encontrada")).toBeVisible();

  // La oficina lo ve como autoevaluado, lo revisa y lo guarda.
  await page.goto("/hoy");
  const row = page.getByRole("link", { name: /Chofer Ejemplo 1/ });
  await expect(row.getByText("Autoevaluado por el chofer")).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/partes/.+/${today}$`));
  await expect(page.getByText("Autoevaluado por el chofer")).toBeVisible();
  await expect(page.getByLabel("Nº de entregas")).toHaveValue("20");
  await page.getByLabel("Nº de entregas").fill("21");
  await page.getByRole("button", { name: "Guardar parte" }).click();
  await expectToast(page, /guardado/i);
  await expect(page.getByText("Revisado", { exact: true })).toBeVisible();

  // El chofer ya no puede modificarlo.
  await p.goto(`/mi-mes/parte/${today}`);
  await expect(p.getByText("Parte revisado")).toBeVisible();
  await expect(p.getByLabel("Nº de entregas")).toHaveValue("21");
  await expect(p.getByLabel("Nº de entregas")).toBeDisabled();
  await expect(p.getByRole("button", { name: "Guardar parte" })).toHaveCount(0);
  await ctx.close();
});
