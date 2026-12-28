import { describe, expect, it } from "vitest";
import { can, homePathFor } from "@/lib/auth/permissions";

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

  it("el chofer solo accede a sus propios datos (consulta y su parte)", () => {
    expect(can(driver, { ownData: ["read"] })).toBe(true);
    expect(can(driver, { ownData: ["update"] })).toBe(true);
    expect(can(driver, { dailyRecord: ["update"] })).toBe(false);
    expect(can(traffic, { ownData: ["update"] })).toBe(false);
    expect(can(driver, { dailyRecord: ["read"] })).toBe(false);
    expect(can(driver, { monthlySheet: ["read"] })).toBe(false);
    expect(can(driver, { settlement: ["read"] })).toBe(false);
  });

  it("página de inicio según el rol (2FA opcional, nunca bloquea)", () => {
    expect(homePathFor({ role: "ADMIN" })).toBe("/hoy");
    expect(homePathFor({ role: "TRAFFIC_MANAGER" })).toBe("/hoy");
    expect(homePathFor({ role: "DRIVER" })).toBe("/mi-mes");
  });
});
