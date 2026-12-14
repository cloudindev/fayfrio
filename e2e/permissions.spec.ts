import { expect, test } from "@playwright/test";
import { login } from "./support/auth";
import { E2E_PASSWORD, USERS, previousMonth } from "./support/env";

test("el jefe de tráfico no puede cerrar meses ni tocar la configuración", async ({ page }) => {
  await login(page, USERS.traffic, E2E_PASSWORD);
  await expect(page).toHaveURL(/\/hoy/);
  await expect(page.getByRole("link", { name: "Configuración" })).toHaveCount(0);

  await page.goto("/configuracion");
  await expect(page).toHaveURL(/\/sin-permiso/);
  await page.goto("/auditoria");
  await expect(page).toHaveURL(/\/sin-permiso/);

  await page.goto(`/liquidaciones/${previousMonth()}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Liquidación");
  await expect(page.getByRole("button", { name: "Cerrar mes" })).toHaveCount(0);

  // Ni por la API.
  const res = await page.request.get(`/api/export/${previousMonth()}/xlsx`);
  expect(res.status()).toBe(403);
});

test("un chofer solo ve su propio mes", async ({ page }) => {
  await login(page, USERS.driver, E2E_PASSWORD);
  await expect(page).toHaveURL(/\/mi-mes/);
  // La vista está desactivada por defecto.
  await expect(page.getByText("Todavía no disponible")).toBeVisible();

  for (const path of ["/hoy", "/choferes", "/liquidaciones"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/mi-mes/);
  }
  expect((await page.request.get("/api/audit/export")).status()).toBe(403);
  expect((await page.request.get(`/api/export/${previousMonth()}/pdf`)).status()).toBe(403);
});
