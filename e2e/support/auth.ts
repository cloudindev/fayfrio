import { type Page, expect } from "@playwright/test";
import { totp } from "./totp";

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

let lastCode: string | null = null;
/** Código TOTP nuevo: si coincide con el último usado, espera a la siguiente ventana de 30 s. */
export async function freshTotp(secret: string): Promise<string> {
  let code = totp(secret);
  while (code === lastCode) {
    await new Promise((r) => setTimeout(r, 1000));
    code = totp(secret);
  }
  lastCode = code;
  return code;
}

/** Deja un interruptor (Switch) activado, esté como esté. */
export async function switchOn(page: Page, label: string) {
  const sw = page.getByLabel(label);
  if ((await sw.getAttribute("aria-checked")) !== "true") await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();
}
