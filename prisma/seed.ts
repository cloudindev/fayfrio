/**
 * Seed idempotente:
 *  - Configuración de importes por defecto (la de la hoja de FayFrio), si no hay ninguna.
 *  - 3 camiones y 5 choferes de ejemplo, si no hay choferes (se omite con SEED_CATALOG=0).
 *  - Un usuario por rol (ADMIN, TRAFFIC_MANAGER, DRIVER) con contraseña aleatoria, si no existen.
 *    Las contraseñas se escriben en .credenciales-<host>.txt (ignorado por git, permisos 600).
 *  - Con SEED_DEMO=1: partes de ejemplo del mes anterior y del actual (hasta ayer).
 *
 * Uso: pnpm db:seed   (lee DATABASE_URL de .env; en producción, exporta las variables antes).
 */
import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { buildPgConfig } from "../lib/db-config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { DEFAULT_KPI_CONFIG } from "../lib/kpi-engine/config";
import { MANUAL_KPI_KEYS } from "../lib/kpi-engine/types";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL");
const prisma = new PrismaClient({ adapter: new PrismaPg(buildPgConfig(url)) });

const CONFIG_EFFECTIVE_FROM = process.env.SEED_CONFIG_FROM ?? "2026-01-01";

function password(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(18), (b) => alphabet[b % alphabet.length]).join("");
}

async function seedConfig() {
  if ((await prisma.kpiConfig.count()) > 0) return console.info("· Configuración: ya existe");
  await prisma.kpiConfig.create({
    data: {
      effectiveFrom: new Date(`${CONFIG_EFFECTIVE_FROM}T00:00:00Z`),
      values: DEFAULT_KPI_CONFIG,
      note: "Valores iniciales de la hoja de FayFrio (seed)",
    },
  });
  console.info(`✓ Configuración por defecto en vigor desde ${CONFIG_EFFECTIVE_FROM}`);
}

async function seedCatalog() {
  const trucks = [
    { plate: "1234LBC", pallets: 8 },
    { plate: "5678KXZ", pallets: 15 },
    { plate: "9012MDF", pallets: 19 },
  ];
  for (const t of trucks)
    await prisma.truck.upsert({ where: { plate: t.plate }, create: t, update: {} });
  if ((await prisma.driver.count()) > 0) return console.info("· Choferes: ya existen");
  const byPlate = Object.fromEntries((await prisma.truck.findMany()).map((t) => [t.plate, t.id]));
  const drivers = [
    {
      name: "Chofer Ejemplo 1",
      defaultTruckId: byPlate["1234LBC"],
      defaultZone: "ORIENTE",
      defaultTransit: "CITY",
    },
    {
      name: "Chofer Ejemplo 2",
      defaultTruckId: byPlate["5678KXZ"],
      defaultZone: "OCCIDENTE",
      defaultTransit: "INDUSTRIAL",
    },
    {
      name: "Chofer Ejemplo 3",
      defaultTruckId: byPlate["9012MDF"],
      defaultZone: "ORIENTE",
      defaultTransit: "INDUSTRIAL",
    },
    {
      name: "Chofer Ejemplo 4",
      defaultTruckId: byPlate["5678KXZ"],
      defaultZone: "OCCIDENTE",
      defaultTransit: "CITY",
    },
    {
      name: "Chofer Ejemplo 5",
      defaultTruckId: byPlate["1234LBC"],
      defaultZone: "ORIENTE",
      defaultTransit: "CITY",
    },
  ] as const;
  // IDs de ejemplo para el modo simulado de las integraciones: sustitúyelos por los reales.
  let n = 1;
  for (const d of drivers) {
    await prisma.driver.create({
      data: { ...d, optimorouteDriverId: `DEMO-${n}`, sesameEmployeeId: `demo-sesame-${n}` },
    });
    n++;
  }
  console.info("✓ 3 camiones y 5 choferes de ejemplo");
}

async function seedUsers(): Promise<string[]> {
  const firstDriver = await prisma.driver.findFirst({ orderBy: { name: "asc" } });
  const users = [
    {
      email: process.env.SEED_ADMIN_EMAIL ?? "admin@fayfrio.local",
      name: "Administrador",
      role: "ADMIN",
      driverId: null,
    },
    {
      email: process.env.SEED_TRAFFIC_EMAIL ?? "trafico@fayfrio.local",
      name: "Jefe de tráfico",
      role: "TRAFFIC_MANAGER",
      driverId: null,
    },
    {
      email: process.env.SEED_DRIVER_EMAIL ?? "chofer1@fayfrio.local",
      name: firstDriver?.name ?? "Chofer",
      role: "DRIVER",
      driverId: firstDriver?.id ?? null,
    },
  ];
  const lines: string[] = [];
  for (const u of users) {
    if (await prisma.user.findUnique({ where: { email: u.email } })) {
      console.info(`· Usuario ${u.email}: ya existe`);
      continue;
    }
    if (u.role === "DRIVER" && !u.driverId) continue;
    if (u.driverId && (await prisma.user.findFirst({ where: { driverId: u.driverId } }))) continue;
    const pass = process.env.SEED_PASSWORD ?? password();
    const id = randomUUID();
    await prisma.user.create({
      data: {
        id,
        email: u.email,
        name: u.name,
        role: u.role,
        emailVerified: true,
        driverId: u.driverId,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            password: await hashPassword(pass),
          },
        },
      },
    });
    lines.push(`${u.role.padEnd(16)} ${u.email}  ${pass}`);
    console.info(`✓ Usuario ${u.role} ${u.email}`);
  }
  return lines;
}

/** Pseudoaleatorio determinista (mulberry32) para que la demo sea reproducible. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function seedDemo() {
  const tz = "Europe/Madrid";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const [y, m] = today.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1));
  const end = new Date(`${today}T00:00:00Z`);
  const drivers = await prisma.driver.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });
  const rand = rng(42);
  let count = 0;
  for (const d of drivers) {
    for (let day = new Date(start); day < end; day.setUTCDate(day.getUTCDate() + 1)) {
      const wd = day.getUTCDay();
      if (wd === 0 || wd === 6) continue;
      const exists = await prisma.dailyRecord.findUnique({
        where: { driverId_date: { driverId: d.id, date: day } },
      });
      if (exists) continue;
      const worked = rand() > 0.05;
      const pending = rand() > 0.9 ? 1 : 0;
      const planned = 15 * 60 + Math.floor(rand() * 8) * 15;
      await prisma.dailyRecord.create({
        data: {
          driverId: d.id,
          date: new Date(day),
          worked,
          ...(worked
            ? {
                truckId: d.defaultTruckId,
                deliveries: 8 + Math.floor(rand() * 22),
                pendingDeliveries: pending,
                justifiedPendingDeliveries: pending && rand() > 0.5 ? 1 : 0,
                pendingReasons: pending ? "Cliente cerrado" : null,
                transitType: d.defaultTransit,
                zone: d.defaultZone,
                loadingMinutes: 35 + Math.floor(rand() * 35),
                platformExcessMinutes: rand() > 0.85 ? 10 + Math.floor(rand() * 25) : 0,
                plannedEndMinutes: planned,
                actualEndMinutes: planned + (rand() > 0.7 ? Math.floor(rand() * 40) - 10 : 0),
                overtimeMinutes: rand() > 0.85 ? 15 + Math.floor(rand() * 45) : 0,
                status: "REVIEWED",
                syncedAt: new Date(),
                reviewedAt: new Date(),
                manualEntries: {
                  create: MANUAL_KPI_KEYS.map((kpi) => {
                    const incident = rand() > 0.96;
                    return {
                      kpi,
                      status: incident ? "INCIDENT" : "OK",
                      incidents: incident ? 1 : 0,
                      note: incident ? "Incidencia de ejemplo" : null,
                    } as const;
                  }),
                },
              }
            : { status: "REVIEWED" }),
        },
      });
      count++;
    }
  }
  console.info(`✓ Demo: ${count} partes de ejemplo`);
}

async function main() {
  await seedConfig();
  // SEED_CATALOG=0 (producción): sin camiones ni choferes de ejemplo, se dan de alta los reales.
  if (process.env.SEED_CATALOG !== "0") await seedCatalog();
  const creds = await seedUsers();
  if (process.env.SEED_DEMO === "1") await seedDemo();
  // Con SEED_PASSWORD (E2E) la contraseña ya es conocida: no se escribe fichero.
  if (creds.length > 0 && !process.env.SEED_PASSWORD) {
    const host = new URL(url!).hostname.replace(/[^a-z0-9.-]/gi, "_");
    const file = `.credenciales-${host}.txt`;
    writeFileSync(
      file,
      `# Usuarios iniciales (${new Date().toISOString()}). Cambia las contraseñas y borra este fichero.\n${creds.join("\n")}\n`,
      { mode: 0o600, flag: "a" },
    );
    console.info(
      `→ Contraseñas guardadas en ${file} (no se sube a git). El admin debe activar 2FA al entrar.`,
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
