import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/env";

const base = {
  APP_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/fayfrio",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  CRON_SECRET: "y".repeat(32),
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
};

describe("parseServerEnv", () => {
  it("acepta una configuración mínima y aplica valores por defecto", () => {
    const env = parseServerEnv(base);
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(env.INTEGRATIONS_MODE).toBe("mock");
  });

  it("trata las variables vacías como no definidas", () => {
    const env = parseServerEnv({ ...base, S3_ENDPOINT: "", SESAME_API_BASE_URL: "  " });
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.SESAME_API_BASE_URL).toBeUndefined();
  });

  it("rechaza secretos cortos y URLs de BD que no son PostgreSQL", () => {
    expect(() =>
      parseServerEnv({ ...base, BETTER_AUTH_SECRET: "corto", DATABASE_URL: "mysql://x" }),
    ).toThrow(/BETTER_AUTH_SECRET[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*BETTER_AUTH_SECRET/);
  });

  it("rechaza una ENCRYPTION_KEY que no sea de 32 bytes", () => {
    expect(() => parseServerEnv({ ...base, ENCRYPTION_KEY: "abc" })).toThrow(/ENCRYPTION_KEY/);
  });

  it("exige las credenciales S3 cuando STORAGE_DRIVER=s3", () => {
    expect(() => parseServerEnv({ ...base, STORAGE_DRIVER: "s3", S3_BUCKET: "b" })).toThrow(
      /S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY/,
    );
  });
});
