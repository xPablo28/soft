#!/usr/bin/env node
/**
 * Create or update an administrator account.
 *
 * Usage:
 *   npm run admin:create -- --email you@example.org --password "a long password"
 *   ADMIN_PASSWORD="a long password" npm run admin:create -- --email you@example.org
 *
 * The password is hashed with scrypt before it is stored. Nothing is ever
 * written in plaintext.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import net from "node:net";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv(path.join(process.cwd(), ".env.local"));
loadEnv(path.join(process.cwd(), ".env"));

function argValue(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index !== -1 && process.argv[index + 1]) return process.argv[index + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  return undefined;
}

function hash(password) {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scryptCallback(password.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(["scrypt", 16384, 8, 1, salt.toString("base64url"), key.toString("base64url")].join("$"));
    });
  });
}

async function main() {
  const email = (argValue("email") ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = argValue("password") ?? process.env.ADMIN_PASSWORD ?? "";
  const role = argValue("role") ?? "admin";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Provide a valid email with --email you@example.org");
    process.exit(1);
  }
  if (password.length < 10) {
    console.error("Provide a password of at least 10 characters with --password or ADMIN_PASSWORD.");
    process.exit(1);
  }
  if (!["admin", "analyst"].includes(role)) {
    console.error("--role must be admin or analyst.");
    process.exit(1);
  }

  const passwordHash = await hash(password);
  const url = process.env.DATABASE_URL?.trim();

  if (url) {
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: url, ssl: /supabase|neon|sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
    await client.connect();
    await client.query(
      `create table if not exists admin_users (
         id uuid primary key default gen_random_uuid(),
         email text not null unique,
         password_hash text not null,
         role text not null default 'admin',
         is_active boolean not null default true,
         created_at timestamptz not null default now(),
         last_login_at timestamptz
       )`,
    );
    await client.query(
      `insert into admin_users (email, password_hash, role, is_active)
       values ($1, $2, $3, true)
       on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role, is_active = true`,
      [email, passwordHash, role],
    );
    await client.end();
    console.log(`Administrator ${email} saved in PostgreSQL (DATABASE_URL).`);
    return;
  }

  // The local development database runs as a server process (npm run dev or
  // scripts/pglite-server.mjs). If it is listening, connect through it instead
  // of opening the data directory from a second process.
  const localServerUrl = `postgresql://postgres@127.0.0.1:${process.env.PGLITE_PORT ?? 5433}/postgres`;
  const serverRunning = await new Promise((resolve) => {
    const socket = net.connect(Number(process.env.PGLITE_PORT ?? 5433), "127.0.0.1");
    socket.setTimeout(800);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });

  if (serverRunning) {
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: localServerUrl });
    await client.connect();
    await client.query(
      `insert into admin_users (email, password_hash, role, is_active)
       values ($1, $2, $3, true)
       on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role, is_active = true`,
      [email, passwordHash, role],
    );
    await client.end();
    console.log(`Administrator ${email} saved through the running local database at ${localServerUrl}.`);
    return;
  }

  // No server running: write to the embedded database directory.
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(dataDir);
  await db.exec(`
    create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now());
    create table if not exists admin_users (
      id uuid primary key default gen_random_uuid(),
      email text not null unique,
      password_hash text not null,
      role text not null default 'admin',
      is_active boolean not null default true,
      created_at timestamptz not null default now(),
      last_login_at timestamptz
    );
  `);
  await db.query(
    `insert into admin_users (email, password_hash, role, is_active)
     values ($1, $2, $3, true)
     on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role, is_active = true`,
    [email, passwordHash, role],
  );
  await db.close();
  console.log(`Administrator ${email} saved in the local database at ${dataDir}.`);
  console.log("Sign in at /admin/login");
}

main().catch((error) => {
  console.error("Could not create the administrator:", error.message);
  process.exit(1);
});
