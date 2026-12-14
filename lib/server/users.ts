import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { type Actor, audit } from "@/lib/server/audit";
import { createUserSchema, updateUserSchema } from "@/lib/validation/catalog";

export async function listUsers() {
  return db().user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      twoFactorEnabled: true,
      driverId: true,
      createdAt: true,
      driver: { select: { name: true } },
    },
  });
}

async function assertDriverFree(driverId: string | null, userId: string | null) {
  if (!driverId) return;
  const taken = await db().user.findFirst({
    where: { driverId, ...(userId ? { NOT: { id: userId } } : {}) },
  });
  if (taken) throw new DomainError("Ese chofer ya está vinculado a otro usuario.");
}

/** Crea un usuario con el plugin admin de Better Auth (contraseña hasheada por Better Auth). */
export async function createUser(actor: Actor, raw: unknown) {
  const input = createUserSchema.parse(raw);
  const existing = await db().user.findUnique({ where: { email: input.email } });
  if (existing) throw new DomainError("Ya existe un usuario con ese email.");
  await assertDriverFree(input.driverId, null);
  const result = await auth().api.createUser({
    headers: await headers(),
    body: {
      email: input.email,
      password: input.password,
      name: input.name,
      role: input.role as never,
    },
  });
  await db().user.update({
    where: { id: result.user.id },
    data: { driverId: input.role === "DRIVER" ? input.driverId : null, emailVerified: true },
  });
  await audit(db(), actor, [
    {
      action: "user.create",
      entity: "User",
      entityId: result.user.id,
      after: { email: input.email, name: input.name, role: input.role, driverId: input.driverId },
    },
  ]);
}

export async function updateUser(actor: Actor, raw: unknown) {
  const input = updateUserSchema.parse(raw);
  if (input.userId === actor.id && input.role !== "ADMIN") {
    throw new DomainError("No puedes quitarte a ti mismo el rol de administrador.");
  }
  const before = await db().user.findUnique({ where: { id: input.userId } });
  if (!before) throw new DomainError("El usuario no existe.");
  await assertDriverFree(input.driverId, input.userId);
  await auth().api.setRole({
    headers: await headers(),
    body: { userId: input.userId, role: input.role as never },
  });
  await db().user.update({
    where: { id: input.userId },
    data: { driverId: input.role === "DRIVER" ? input.driverId : null },
  });
  await audit(db(), actor, [
    {
      action: "user.update",
      entity: "User",
      entityId: input.userId,
      before: { role: before.role, driverId: before.driverId },
      after: { role: input.role, driverId: input.role === "DRIVER" ? input.driverId : null },
    },
  ]);
}

export async function setUserActive(actor: Actor, userId: string, active: boolean) {
  if (userId === actor.id) throw new DomainError("No puedes desactivar tu propia cuenta.");
  const h = await headers();
  if (active) await auth().api.unbanUser({ headers: h, body: { userId } });
  else
    await auth().api.banUser({
      headers: h,
      body: { userId, banReason: "Desactivado por un administrador" },
    });
  await audit(db(), actor, [
    { action: active ? "user.activate" : "user.deactivate", entity: "User", entityId: userId },
  ]);
}

export async function resetUserPassword(actor: Actor, userId: string, password: string) {
  if (password.length < 10)
    throw new DomainError("La contraseña debe tener al menos 10 caracteres.");
  await auth().api.setUserPassword({
    headers: await headers(),
    body: { userId, newPassword: password },
  });
  await audit(db(), actor, [
    {
      action: "user.password",
      entity: "User",
      entityId: userId,
      reason: "Contraseña restablecida por un administrador",
    },
  ]);
}
