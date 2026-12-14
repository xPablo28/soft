/**
 * Apply the schema to the local PGlite server.
 *
 * PGlite is single-owner: the database directory may only be opened by one
 * process at a time. The dev database server started by `npm run db` already
 * applies the schema on boot, so this script talks to it over the wire
 * protocol rather than opening the directory itself.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5434/postgres";
const client = new pg.Client({ connectionString: url });
const migrationsDir = path.join(process.cwd(), "supabase", "migrations");

try {
  await client.connect();
  await client.query(`
    create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `);
  const migrations = readdirSync(migrationsDir)
    .filter((file) => /^\d+_[a-z0-9_]+\.sql$/i.test(file))
    .sort();
  for (const file of migrations) {
    const name = path.basename(file, ".sql");
    const applied = await client.query("select 1 from schema_migrations where name = $1", [name]);
    if (applied.rowCount) continue;
    await client.query("begin");
    try {
      await client.query(readFileSync(path.join(migrationsDir, file), "utf8"));
      await client.query("insert into schema_migrations (name) values ($1) on conflict do nothing", [name]);
      await client.query("commit");
      console.log("Schema applied:", file);
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  }
} catch (error) {
  console.error("Could not apply the schema:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
