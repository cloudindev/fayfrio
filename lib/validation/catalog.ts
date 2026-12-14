import { z } from "zod";
import { ROLES } from "@/lib/auth/roles";
import { PALLET_SIZES, TRANSIT_TYPES, ZONES } from "@/lib/kpi-engine/types";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const driverSchema = z.object({
  id: z.string().min(1).nullable(),
  name: z.string().trim().min(2, "Nombre obligatorio").max(120),
  dni: optionalText(20).refine(
    (v) => v === null || /^[0-9XYZ][0-9]{7}[A-Z]$/i.test(v),
    "DNI/NIE no válido",
  ),
  active: z.boolean(),
  optimorouteDriverId: optionalText(100),
  sesameEmployeeId: optionalText(100),
  defaultZone: z.enum(ZONES).nullable(),
  defaultTransit: z.enum(TRANSIT_TYPES).nullable(),
  defaultTruckId: z.string().min(1).nullable(),
});
export type DriverInput = z.infer<typeof driverSchema>;

export const truckSchema = z.object({
  id: z.string().min(1).nullable(),
  plate: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Matrícula obligatoria")
    .max(15)
    .transform((v) => v.replace(/\s+/g, "")),
  pallets: z.union(
    PALLET_SIZES.map((n) => z.literal(n)) as [z.ZodLiteral<8>, ...z.ZodLiteral<number>[]],
    {
      error: `Palés: ${PALLET_SIZES.join(", ")}`,
    },
  ),
  active: z.boolean(),
  optimorouteVehicleId: optionalText(100),
});
export type TruckInput = z.infer<typeof truckSchema>;

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2, "Nombre obligatorio").max(120),
    email: z.email("Email no válido").toLowerCase(),
    role: z.enum(ROLES),
    driverId: z.string().min(1).nullable(),
    password: z.string().min(10, "Mínimo 10 caracteres").max(128),
  })
  .refine((v) => v.role !== "DRIVER" || v.driverId !== null, {
    path: ["driverId"],
    message: "Un usuario chofer debe estar vinculado a un chofer",
  });
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    userId: z.string().min(1),
    role: z.enum(ROLES),
    driverId: z.string().min(1).nullable(),
  })
  .refine((v) => v.role !== "DRIVER" || v.driverId !== null, {
    path: ["driverId"],
    message: "Un usuario chofer debe estar vinculado a un chofer",
  });
