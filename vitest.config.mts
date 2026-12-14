import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig usa jsx: "preserve" (Next); en los tests compilamos JSX con el runtime automático.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // `server-only` lanza fuera de un Server Component; en tests es un módulo vacío.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", ".next/**", "e2e/**", "lib/generated/**"],
    env: { TZ: "Europe/Madrid" },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      // El motor de cálculo (Fase 1) debe mantener ≥ 95 % de cobertura.
      include: ["lib/kpi-engine/**/*.ts"],
      exclude: ["**/*.test.ts", "**/index.ts"],
      thresholds: { lines: 95, functions: 95, branches: 95, statements: 95 },
    },
  },
});
