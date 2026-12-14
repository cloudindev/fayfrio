import { describe, expect, it } from "vitest";
import { buildPgConfig } from "@/lib/db-config";
import { SUPABASE_ROOT_CA_2021 } from "@/lib/supabase-ca";

describe("buildPgConfig", () => {
  it("en Supabase verifica TLS con su CA y quita sslmode de la URL", () => {
    const config = buildPgConfig(
      "postgresql://postgres.ref:pw@aws-1-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=require",
    );
    expect(config.connectionString).not.toContain("sslmode");
    expect(config.ssl).toEqual({ ca: SUPABASE_ROOT_CA_2021, rejectUnauthorized: true });
    expect(config.max).toBe(5);
  });

  it("fuera de Supabase deja la URL tal cual", () => {
    const url = "postgresql://u:p@localhost:5432/fayfrio";
    expect(buildPgConfig(url, 2)).toEqual({ connectionString: url, max: 2 });
  });

  it("la CA embebida es un certificado PEM", () => {
    expect(SUPABASE_ROOT_CA_2021).toMatch(
      /^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----\s*$/,
    );
  });
});
