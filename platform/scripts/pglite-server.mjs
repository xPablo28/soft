#!/usr/bin/env node
/**
 * Local PostgreSQL-compatible server (PGlite over the PG wire protocol).
 * Usage: node scripts/pglite-server.mjs [port] [dataDir]
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const port = Number(process.argv[2] ?? 5434);
const dataDir = path.resolve(process.argv[3] ?? path.join(root, ".data", "pglite"));
fs.mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create(dataDir);
await db.exec(`
  create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  );
`);

const migrationsDir = path.join(root, "supabase", "migrations");
if (fs.existsSync(migrationsDir)) {
  const migrations = fs.readdirSync(migrationsDir)
    .filter((file) => /^\d+_[a-z0-9_]+\.sql$/i.test(file))
    .sort();
  for (const file of migrations) {
    const name = path.basename(file, ".sql");
    const applied = await db.query("select name from schema_migrations where name = $1", [name]);
    if (applied.rows.length > 0) continue;
    await db.exec(fs.readFileSync(path.join(migrationsDir, file), "utf8"));
    await db.query("insert into schema_migrations (name) values ($1) on conflict do nothing", [name]);
    console.log(`[db] applied schema ${name}`);
  }
}

const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 10 });
await server.start();
console.log(`[db] PostgreSQL-compatible server ready on 127.0.0.1:${port} (data: ${dataDir})`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
