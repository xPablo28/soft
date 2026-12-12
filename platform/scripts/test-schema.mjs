#!/usr/bin/env node
/**
 * Verify that the production schema can initialize an empty PostgreSQL database.
 * Running it twice also checks the migration remains safe to re-apply.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/0001_init.sql"), "utf8");
const database = new PGlite();

await database.waitReady;
try {
  await database.exec(migration);
  await database.exec(migration);

  const tables = await database.query(`
    select table_name
      from information_schema.tables
     where table_schema = 'public'
       and table_name = any($1::text[])
  `, [["users", "universities", "campuses", "hostels", "room_categories"]]);
  assert.equal(tables.rows.length, 5, "core marketplace tables should exist after a fresh migration");

  const campusForeignKey = await database.query(`
    select 1
      from pg_constraint
     where conrelid = 'student_universities'::regclass
       and conname = 'student_universities_campus_id_fkey'
  `);
  assert.equal(campusForeignKey.rows.length, 1, "student university campus reference should be installed");

  console.log("Fresh database schema migration and repeat application passed.");
} finally {
  await database.close();
}
