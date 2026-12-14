import "server-only";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { type Actor, audit, diffEntries } from "@/lib/server/audit";
import { driverSchema, truckSchema } from "@/lib/validation/catalog";

const DRIVER_FIELDS = [
  "name",
  "dni",
  "active",
  "optimorouteDriverId",
  "sesameEmployeeId",
  "defaultZone",
  "defaultTransit",
  "defaultTruckId",
] as const;
const TRUCK_FIELDS = ["plate", "pallets", "active", "optimorouteVehicleId"] as const;

function uniqueError(error: unknown, messages: Record<string, string>): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = String((error.meta as { target?: unknown } | undefined)?.target ?? "");
    const match = Object.entries(messages).find(([field]) => target.includes(field));
    throw new DomainError(match?.[1] ?? "Ya existe un registro con esos datos.");
  }
  throw error;
}

export async function listDrivers() {
  return db().driver.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { defaultTruck: true, user: { select: { id: true, email: true } } },
  });
}

export async function saveDriver(actor: Actor, raw: unknown) {
  const { id, ...data } = driverSchema.parse(raw);
  try {
    return await db().$transaction(async (tx) => {
      const before = id ? await tx.driver.findUnique({ where: { id } }) : null;
      if (id && !before) throw new DomainError("El chofer no existe.");
      const driver = id
        ? await tx.driver.update({ where: { id }, data })
        : await tx.driver.create({ data });
      await audit(
        tx,
        actor,
        diffEntries(
          { action: id ? "driver.update" : "driver.create", entity: "Driver", entityId: driver.id },
          before,
          data,
          DRIVER_FIELDS,
        ),
      );
      return driver;
    });
  } catch (error) {
    uniqueError(error, {
      optimorouteDriverId: "Ese ID de OptimoRoute ya está asignado a otro chofer.",
      sesameEmployeeId: "Ese ID de Sesame ya está asignado a otro chofer.",
    });
  }
}

export async function listTrucks() {
  return db().truck.findMany({ orderBy: [{ active: "desc" }, { plate: "asc" }] });
}

export async function saveTruck(actor: Actor, raw: unknown) {
  const { id, ...data } = truckSchema.parse(raw);
  try {
    return await db().$transaction(async (tx) => {
      const before = id ? await tx.truck.findUnique({ where: { id } }) : null;
      if (id && !before) throw new DomainError("El camión no existe.");
      const truck = id
        ? await tx.truck.update({ where: { id }, data })
        : await tx.truck.create({ data });
      await audit(
        tx,
        actor,
        diffEntries(
          { action: id ? "truck.update" : "truck.create", entity: "Truck", entityId: truck.id },
          before,
          data,
          TRUCK_FIELDS,
        ),
      );
      return truck;
    });
  } catch (error) {
    uniqueError(error, {
      plate: "Ya existe un camión con esa matrícula.",
      optimorouteVehicleId: "Ese ID de OptimoRoute ya está asignado a otro camión.",
    });
  }
}
