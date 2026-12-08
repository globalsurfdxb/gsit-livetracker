/**
 * Local PostgreSQL 16 without Docker (uses the `embedded-postgres` binaries).
 * Run in its own terminal: `npm run db:embedded` — data is kept in ./.pgdata.
 * Matches the credentials in .env.example, so the rest of the setup is identical.
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.cwd(), ".pgdata");
const port = Number(process.env.PGPORT ?? 5432);

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "gsit",
    password: "gsit",
    port,
    persistent: true,
  });
  const fresh = !existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase("gsit_tracker");
  console.log(`Embedded PostgreSQL running on localhost:${port} (data: ${dataDir}). Ctrl+C to stop.`);
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
