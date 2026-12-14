// PostgreSQL 17 local (embedded-postgres): sin Docker ni instalación en el sistema.
// Uso: pnpm db:local            → arranca en el puerto 54322 y crea las BD fayfrio y fayfrio_e2e
//      Ctrl+C para pararlo. Los datos quedan en .data/postgres.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_PG_PORT ?? 54322);
const databaseDir = path.resolve(process.env.LOCAL_PG_DIR ?? ".data/postgres");
const fresh = !existsSync(path.join(databaseDir, "PG_VERSION"));

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  onLog: () => {},
});

if (fresh) await pg.initialise();
await pg.start();
for (const name of ["fayfrio", "fayfrio_e2e"]) {
  try {
    await pg.createDatabase(name);
  } catch {
    // ya existe
  }
}
console.info(`PostgreSQL local listo: postgresql://postgres:postgres@127.0.0.1:${port}/fayfrio`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
