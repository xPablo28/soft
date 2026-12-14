/**
 * Database access.
 *
 * Production: any PostgreSQL server (Supabase, Neon, RDS ...) via DATABASE_URL,
 * connected as the owner role. Row Level Security is enabled with no policies,
 * so the public Supabase keys have no access; the server enforces authorisation.
 *
 * Development: PGlite over the PostgreSQL wire protocol (`npm run db`).
 *
 * All money is stored in minor units (pesewas) as bigint.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "No database is configured. Set DATABASE_URL to a PostgreSQL connection string and redeploy.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

export type Tx = {
  query<T extends QueryResultRow = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number }>;
  exec(sql: string): Promise<void>;
};

const MIGRATION_NAMES = ["0001_init", "0002_password_change_required", "0003_demo_inventory"] as const;
const SCHEMA_LOCK_KEY = 782_394_118;

function schemaPath(name: (typeof MIGRATION_NAMES)[number]): string {
  const fileName = `${name}.sql`;
  const candidates = [
    path.join(process.cwd(), "supabase", "migrations", fileName),
    path.join(process.cwd(), ".next", "server", "supabase", "migrations", fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Database schema file not found.");
}

async function applySchema(db: Tx) {
  await db.exec(`
    create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
  `);
  // Advisory lock serialises migrations across server instances. Each migration
  // is idempotent, so the loop remains safe on engines without advisory locks.
  await db.exec(`select pg_advisory_lock(${SCHEMA_LOCK_KEY})`).catch(() => undefined);
  try {
    for (const name of MIGRATION_NAMES) {
      const applied = await db.query("select name from schema_migrations where name = $1", [name]);
      if (applied.rows.length > 0) continue;
      await db.exec(fs.readFileSync(schemaPath(name), "utf8"));
      await db.query("insert into schema_migrations (name) values ($1) on conflict do nothing", [name]);
    }
  } finally {
    await db.exec(`select pg_advisory_unlock(${SCHEMA_LOCK_KEY})`).catch(() => undefined);
  }
}

type Cache = { pool?: Pool; ready?: Promise<Pool> };

const globalForDb = globalThis as unknown as { __hostelPlatformDb?: Cache };
const cache: Cache = (globalForDb.__hostelPlatformDb ??= {});

function getPool(): Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new DatabaseNotConfiguredError();
  if (cache.pool) return cache.pool;
  const needsSsl = /supabase\.(co|com)|neon\.tech|sslmode=require/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    ssl: needsSsl && !/sslmode=disable/.test(url) ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  pool.on("error", (error) => console.error("[db] idle client error", error.message));
  cache.pool = pool;
  return pool;
}

export async function db(): Promise<Pool> {
  const pool = getPool();
  if (!cache.ready) {
    cache.ready = (async () => {
      const client = await pool.connect();
      try {
        await applySchema({
          query: async (text, params) => {
            const result = await client.query(text, params as unknown[]);
            return { rows: result.rows, rowCount: result.rowCount ?? 0 };
          },
          exec: (sql) => client.query(sql).then(() => undefined),
        });
      } finally {
        client.release();
      }
      return pool;
    })();
  }
  await cache.ready;
  return pool;
}

export async function query<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const pool = await db();
  const result = await pool.query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/**
 * Run `fn` inside a database transaction. Row-level locks taken inside are held
 * for the duration, which is how inventory and payment updates stay consistent.
 */
export async function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const pool = await db();
  const client: PoolClient = await pool.connect();
  try {
    await client.query("begin");
    const tx: Tx = {
      query: async (text, params = []) => {
        const result = await client.query(text, params);
        return { rows: result.rows, rowCount: result.rowCount ?? 0 };
      },
      exec: async (sql) => {
        await client.query(sql);
      },
    };
    const result = await fn(tx);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** True when a serverless deployment has no database configured. */
export function isDatabaseMissing(): boolean {
  if (process.env.DATABASE_URL?.trim()) return false;
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}
