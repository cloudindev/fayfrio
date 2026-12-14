import "server-only";
import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas con Zod.
 * Se validan de forma perezosa (en la primera llamada) para que `next build`
 * no necesite secretos reales.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url(),
  /** Pooler de Supabase en modo transacción (puerto 6543). Lo usa la app. */
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "DATABASE_URL debe empezar por postgresql://"),
  /** Pooler en modo sesión (puerto 5432). Solo para migraciones. */
  DIRECT_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "DIRECT_URL debe empezar por postgresql://")
    .optional(),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET debe tener al menos 32 caracteres"),
  BETTER_AUTH_URL: z.url(),
  CRON_SECRET: z.string().min(32, "CRON_SECRET debe tener al menos 32 caracteres"),
  /** Clave (base64, 32 bytes) para cifrar en BD las claves de API de integraciones. */
  ENCRYPTION_KEY: z
    .string()
    .refine(
      (v) => Buffer.from(v, "base64").length === 32,
      "ENCRYPTION_KEY debe ser 32 bytes en base64",
    ),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  INTEGRATIONS_MODE: z.enum(["mock", "live"]).default("mock"),
  OPTIMOROUTE_API_KEY: z.string().optional(),
  SESAME_API_TOKEN: z.string().optional(),
  SESAME_API_BASE_URL: z.url().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Valida un conjunto de variables. Las vacías (`S3_ENDPOINT=`) cuentan como no definidas.
 * Exportada para tests; en la app usa `env()`.
 */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v.trim() !== ""),
  );
  const parsed = serverEnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Variables de entorno inválidas:\n${issues}`);
  }
  if (parsed.data.STORAGE_DRIVER === "s3") {
    const missing = (
      ["S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const
    ).filter((k) => !parsed.data[k]);
    if (missing.length > 0) {
      throw new Error(`STORAGE_DRIVER=s3 requiere: ${missing.join(", ")}`);
    }
  }
  return parsed.data;
}

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
