import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test as setup } from "@playwright/test";
import { expectToast, freshTotp, login } from "./support/auth";
import { ADMIN_SECRET_FILE, ADMIN_STATE, E2E_PASSWORD, USERS } from "./support/env";

setup(
  "el administrador debe activar la verificación en dos pasos antes de usar la app",
  async ({ page }) => {
    await login(page, USERS.admin, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/cuenta\/seguridad/);

    // Aunque intente ir a otra página, vuelve a la de seguridad.
    await page.goto("/configuracion");
    await expect(page).toHaveURL(/\/cuenta\/seguridad/);

    await page.getByLabel("Confirma tu contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Empezar" }).click();
    const secret = (await page.locator("code").first().textContent())?.trim() ?? "";
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    await page.getByLabel("Código de 6 dígitos").fill(await freshTotp(secret));
    await page.getByRole("button", { name: "Activar" }).click();
    await expect(page.getByText("Guarda estos códigos de recuperación")).toBeVisible();

    mkdirSync("e2e/.auth", { recursive: true });
    writeFileSync(ADMIN_SECRET_FILE, secret, { mode: 0o600 });
    // La sesión se renueva al activar 2FA: entramos de nuevo con el segundo factor.
    await page.context().clearCookies();
    await login(page, USERS.admin, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/login\/2fa/);
    await page.getByLabel("Código").fill(await freshTotp(secret));
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page).toHaveURL(/\/hoy/);
    await page.context().storageState({ path: ADMIN_STATE });
    void expectToast;
  },
);
