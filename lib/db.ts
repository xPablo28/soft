/**
 * Database connection.
 *
 * Production: any PostgreSQL server (Supabase, Neon, RDS...) configured with
 * DATABASE_URL.
 *
 * Development / single-server: when DATABASE_URL is not set, a PostgreSQL-
 * compatible database (PGlite, the official Postgres WASM build) is kept on
 * disk under .data/pglite. `npm run dev` starts it as a small database server
 * so it works exactly like PostgreSQL. This is not suitable for serverless
 * hosting, where each instance would get its own copy: set DATABASE_URL there.
 *
 * The schema in supabase/migrations/0001_init.sql is applied automatically on
 * first use, whether the server is PostgreSQL or PGlite.
 */

import fs from "node:fs";
import path from "node:path";
import { Pool, type QueryResultRow } from "pg";
import { PGlite } from "@electric-sql/pglite";

export type QueryResult<T = Record<string, unknown>> = {
  rows: T[];
  rowCount: number;
};

export interface Db {
  readonly driver: "postgres" | "pglite";
  query<T extends QueryResultRow = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>>;
  /** Execute a multi-statement SQL script without parameters. */
  exec(sql: string): Promise<void>;
}

const MIGRATION_NAME = "0001_init";
const SCHEMA_LOCK_KEY = 782_394_117;

function schemaPath(): string {
  const candidates = [
    path.join(process.cwd(), "supabase", "migrations", "0001_init.sql"),
    path.join(process.cwd(), "lib", "schema.sql"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Database schema file not found.");
}

const SCHEMA_SQL = () => fs.readFileSync(schemaPath(), "utf8");

type GlobalCache = { db?: Promise<Db> };

const globalForDb = globalThis as unknown as { __hostelResearchDb?: GlobalCache };
const cache: GlobalCache = (globalForDb.__hostelResearchDb ??= {});

function createPostgres(url: string): Db {
  const needsSsl = /supabase\.(co|com)|neon\.tech|sslmode=require/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 4),
    ssl: needsSsl && !/sslmode=disable/.test(url) ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  // A dropped connection must not take the whole server process down: the
  // pool discards it and the next query opens a new one.
  pool.on("error", (error) => {
    console.error("[db] idle client error", error.message);
  });
  return {
    driver: "postgres",
    async query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
      const result = await pool.query<T>(text, params);
      return { rows: result.rows, rowCount: result.rowCount ?? 0 };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
  };
}

/** True when running on a serverless platform without a database. */
export function isMisconfigured(): boolean {
  if (process.env.DATABASE_URL?.trim()) return false;
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "No database is configured. Set the DATABASE_URL environment variable to a PostgreSQL connection string " +
        "(for example a Supabase project) and redeploy.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

function createPglite(): Db {
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const lite = new PGlite(dataDir);

  // PGlite serialises queries internally; a small queue keeps multi-statement
  // migration execution ordered relative to normal queries in this process.
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  }

  return {
    driver: "pglite",
    query<R extends QueryResultRow>(text: string, params: unknown[] = []) {
      return serial(async () => {
        const result = await lite.query<R>(text, params);
        return { rows: result.rows, rowCount: result.rows.length };
      });
    },
    exec(sql: string) {
      return serial(async () => {
        await lite.exec(sql);
      });
    },
  };
}

/**
 * Applies the schema once per database. A PostgreSQL advisory lock serialises
 * concurrent instances (for example several serverless cold starts); the
 * embedded driver is protected by its in-process queue instead.
 */
async function runMigrations(db: Db) {
  if (db.driver === "postgres") {
    await db.exec(`select pg_advisory_lock(${SCHEMA_LOCK_KEY})`);
  }
  try {
    await db.exec(`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      );
    `);
    const applied = await db.query<{ name: string }>(
      "select name from schema_migrations where name = $1",
      [MIGRATION_NAME],
    );
    if (applied.rows.length === 0) {
      await db.exec(SCHEMA_SQL());
      await db.query("insert into schema_migrations (name) values ($1) on conflict do nothing", [MIGRATION_NAME]);
    }
  } finally {
    if (db.driver === "postgres") {
      await db.exec(`select pg_advisory_unlock(${SCHEMA_LOCK_KEY})`);
    }
  }
}

async function bootstrapAdmin(db: Db) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 10) return;
  const existing = await db.query<{ count: string }>("select count(*)::text as count from admin_users");
  if (Number(existing.rows[0]?.count ?? "0") > 0) return;

  const { hashPassword } = await import("./password");
  await db.query(
    `insert into admin_users (email, password_hash, role) values ($1, $2, 'admin')
     on conflict (email) do nothing`,
    [email, await hashPassword(password)],
  );
  console.warn(`[auth] bootstrapped administrator account for ${email}.`);
}

export function getDb(): Promise<Db> {
  if (isMisconfigured()) return Promise.reject(new DatabaseNotConfiguredError());
  cache.db ??= (async () => {
    const url = process.env.DATABASE_URL?.trim();
    const db = url ? createPostgres(url) : createPglite();
    await runMigrations(db);
    await bootstrapAdmin(db);
    return db;
  })().catch((error) => {
    cache.db = undefined;
    throw error;
  });
  return cache.db;
}

/** Convenience helper: run a parameterised query. */
export async function sql<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(text, params);
  return result.rows;
}

export function databaseKind(): "postgres" | "pglite" {
  return process.env.DATABASE_URL?.trim() ? "postgres" : "pglite";
}
