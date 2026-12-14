import { expect, test } from "@playwright/test";

test("sin sesión, la portada lleva al login en español y con cabeceras de seguridad", async ({
  page,
}) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("las API protegidas responden 401 sin sesión", async ({ request }) => {
  for (const path of [
    "/api/audit/export",
    "/api/files/incidencias/2026-01/abcdefabcdefabcdef.jpg",
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(401);
  }
});
