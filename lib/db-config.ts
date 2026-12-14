import type { PoolConfig } from "pg";
import { SUPABASE_ROOT_CA_2021 } from "@/lib/supabase-ca";

/**
 * Configuración del pool de `pg` a partir de DATABASE_URL.
 *
 * `pg` trata `sslmode=require` como `verify-full`, y Supabase firma sus certificados con su
 * propia CA. Para hosts de Supabase quitamos `sslmode` de la URL (si no, sobrescribe `ssl`)
 * y verificamos el certificado contra la CA raíz de Supabase: TLS con verificación completa.
 */
export function buildPgConfig(databaseUrl: string, max = 5): PoolConfig {
  const url = new URL(databaseUrl);
  const isSupabase =
    url.hostname.endsWith(".supabase.com") || url.hostname.endsWith(".supabase.co");
  if (!isSupabase) {
    return { connectionString: databaseUrl, max };
  }
  url.searchParams.delete("sslmode");
  return {
    connectionString: url.toString(),
    ssl: { ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true },
    max,
  };
}
