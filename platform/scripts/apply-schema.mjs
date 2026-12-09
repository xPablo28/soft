/**
 * Apply the schema to the local PGlite server.
 *
 * PGlite is single-owner: the database directory may only be opened by one
 * process at a time. The dev database server started by `npm run db` already
 * applies the schema on boot, so this script talks to it over the wire
 * protocol rather than opening the directory itself.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5434/postgres";
const client = new pg.Client({ connectionString: url });
const sqlPath = path.join(process.cwd(), "supabase", "migrations", "0001_init.sql");
const sql = readFileSync(sqlPath, "utf8");

try {
  await client.connect();
  await client.query("select 1");
  await client.query(sql);
  console.log("Schema applied:", path.basename(sqlPath));
} catch (error) {
  console.error("Could not apply the schema:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
