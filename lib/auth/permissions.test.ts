import { describe, expect, it } from "vitest";
import { can, homePathFor, needsTwoFactorSetup } from "@/lib/auth/permissions";

describe("matriz de permisos", () => {
  const admin = { role: "ADMIN" as const };
  const traffic = { role: "TRAFFIC_MANAGER" as const };
  const driver = { role: "DRIVER" as const };

  it("el administrador puede todo", () => {
    expect(can(admin, { config: ["update"] })).toBe(true);
    expect(can(admin, { settlement: ["close", "reopen", "export"] })).toBe(true);
    expect(can(admin, { user: ["create", "set-role"] })).toBe(true);
    expect(can(admin, { audit: ["read", "export"] })).toBe(true);
  });

  it("el jefe de tráfico no toca configuración ni cierra meses", () => {
    expect(can(traffic, { dailyRecord: ["read", "update"] })).toBe(true);
    expect(can(traffic, { monthlySheet: ["read"] })).toBe(true);
    expect(can(traffic, { sync: ["run"] })).toBe(true);
    expect(can(traffic, { config: ["update"] })).toBe(false);
    expect(can(traffic, { config: ["read"] })).toBe(false);
    expect(can(traffic, { settlement: ["close"] })).toBe(false);
    expect(can(traffic, { settlement: ["reopen"] })).toBe(false);
    expect(can(traffic, { adjustment: ["create"] })).toBe(false);
    expect(can(traffic, { user: ["create"] })).toBe(false);
  });

  it("el chofer solo lee sus datos", () => {
    expect(can(driver, { ownData: ["read"] })).toBe(true);
    expect(can(driver, { dailyRecord: ["read"] })).toBe(false);
    expect(can(driver, { monthlySheet: ["read"] })).toBe(false);
    expect(can(driver, { settlement: ["read"] })).toBe(false);
  });

  it("2FA obligatorio para administradores", () => {
    expect(needsTwoFactorSetup({ role: "ADMIN", twoFactorEnabled: false })).toBe(true);
    expect(needsTwoFactorSetup({ role: "ADMIN", twoFactorEnabled: true })).toBe(false);
    expect(needsTwoFactorSetup({ role: "TRAFFIC_MANAGER", twoFactorEnabled: false })).toBe(false);
    expect(homePathFor({ role: "ADMIN", twoFactorEnabled: false })).toBe("/cuenta/seguridad");
    expect(homePathFor({ role: "ADMIN", twoFactorEnabled: true })).toBe("/hoy");
    expect(homePathFor({ role: "DRIVER", twoFactorEnabled: false })).toBe("/mi-mes");
  });
});
