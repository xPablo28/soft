#!/usr/bin/env node
/**
 * Local PostgreSQL-compatible server for development and single-server use.
 *
 * PGlite (PostgreSQL compiled to WebAssembly) is exposed over the standard
 * PostgreSQL wire protocol, so the application connects with the same driver
 * and SQL it uses against Supabase. The schema is applied once, in this
 * process, before any client connects.
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.argv[2] ?? 5433);
const dataDir = process.argv[3] ?? path.join(process.cwd(), ".data", "pglite");
const db = await PGlite.create(dataDir);

await db.exec(`
  create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  );
`);

const schemaFile = path.join(process.cwd(), "supabase", "migrations", "0001_init.sql");
if (fs.existsSync(schemaFile)) {
  const applied = await db.query("select name from schema_migrations where name = '0001_init'");
  if (applied.rows.length === 0) {
    await db.exec(fs.readFileSync(schemaFile, "utf8"));
    await db.query("insert into schema_migrations (name) values ('0001_init') on conflict do nothing");
    console.log("[db] applied schema 0001_init");
  }
} else {
  console.warn("[db] schema file supabase/migrations/0001_init.sql not found; skipping migration");
}

const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 8 });
await server.start();
console.log(`[db] PostgreSQL-compatible server ready on 127.0.0.1:${port} (data: ${dataDir})`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
