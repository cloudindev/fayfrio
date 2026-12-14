import { describe, expect, it } from "vitest";
import { createUserSchema, driverSchema, truckSchema } from "@/lib/validation/catalog";

describe("catálogos", () => {
  it("normaliza matrículas y valida palés", () => {
    expect(
      truckSchema.parse({
        id: null,
        plate: " 1234 klm ",
        pallets: 19,
        active: true,
        optimorouteVehicleId: "",
      }),
    ).toMatchObject({ plate: "1234KLM", optimorouteVehicleId: null });
    expect(
      truckSchema.safeParse({
        id: null,
        plate: "1234KLM",
        pallets: 12,
        active: true,
        optimorouteVehicleId: null,
      }).success,
    ).toBe(false);
  });

  it("valida DNI/NIE opcional", () => {
    const base = {
      id: null,
      name: "Ana Pérez",
      active: true,
      optimorouteDriverId: null,
      sesameEmployeeId: null,
      defaultZone: null,
      defaultTransit: null,
      defaultTruckId: null,
    };
    expect(driverSchema.parse({ ...base, dni: "" }).dni).toBeNull();
    expect(driverSchema.safeParse({ ...base, dni: "12345678Z" }).success).toBe(true);
    expect(driverSchema.safeParse({ ...base, dni: "X1234567L" }).success).toBe(true);
    expect(driverSchema.safeParse({ ...base, dni: "123" }).success).toBe(false);
  });

  it("un usuario chofer debe tener chofer vinculado", () => {
    const user = {
      name: "Ana",
      email: "ANA@Example.com",
      role: "DRIVER",
      driverId: null,
      password: "una-clave-larga",
    };
    expect(createUserSchema.safeParse(user).success).toBe(false);
    expect(createUserSchema.parse({ ...user, driverId: "d1" }).email).toBe("ana@example.com");
  });
});
