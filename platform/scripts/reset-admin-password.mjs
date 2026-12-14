#!/usr/bin/env node
/**
 * Securely rotate an existing administrator password without putting the new
 * password in shell history, process arguments, logs or chat. The next sign-in
 * is restricted to choosing a permanent password before normal access resumes.
 *
 * Usage:
 *   npm run admin:reset -- --email admin@example.com --production --env-file .env.production.local
 *   npm run admin:reset -- --email admin@hostelghana.test --local
 *
 * The production flag requires a non-loopback DATABASE_URL and an interactive
 * confirmation. The local flag only permits a loopback database.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { createInterface } from "node:readline";
import { StringDecoder } from "node:string_decoder";
import { connectionString, hashPassword, loadEnv } from "./_shared.mjs";

const args = process.argv.slice(2);
const valueAfter = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};

function loadEnvFile(fileName) {
  const filePath = path.resolve(fileName);
  if (!fs.existsSync(filePath)) throw new Error(`Environment file not found: ${filePath}`);
  for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] === undefined) process.env[key] = raw.replace(/^["']|["']$/g, "");
  }
}

function askLine(question) {
  return new Promise((resolve) => {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    terminal.question(question, (answer) => {
      terminal.close();
      resolve(answer);
    });
  });
}

function askSecret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    return Promise.reject(new Error("Run this command in an interactive terminal so the password can be entered without echo."));
  }

  return new Promise((resolve, reject) => {
    const previousRawMode = process.stdin.isRaw ?? false;
    const decoder = new StringDecoder("utf8");
    let value = "";
    let finished = false;

    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(previousRawMode);
      process.stdin.pause();
    };
    const finish = (error, answer) => {
      if (finished) return;
      finished = true;
      cleanup();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(answer);
    };
    const onData = (chunk) => {
      for (const character of decoder.write(chunk)) {
        if (character === "\u0003") return finish(new Error("Cancelled."));
        if (character === "\r" || character === "\n") return finish(null, value);
        if (character === "\u007f" || character === "\b") {
          value = Array.from(value).slice(0, -1).join("");
        } else if (character >= " ") {
          value += character;
        }
      }
    };

    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
  });
}

function validatePassword(password) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[a-zA-Z]/.test(password)) return "Include at least one letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  return null;
}

async function main() {
  const email = (valueAfter("--email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Provide a valid administrator address with --email.");
  }

  const isProduction = args.includes("--production");
  const isLocal = args.includes("--local");
  if (isProduction === isLocal) {
    throw new Error("Choose exactly one target: --production or --local.");
  }

  const envFile = valueAfter("--env-file");
  if (envFile) loadEnvFile(envFile);
  loadEnv();

  const databaseUrl = connectionString();
  let databaseHost;
  try {
    databaseHost = new URL(databaseUrl).hostname;
  } catch {
    throw new Error("DATABASE_URL is invalid or missing.");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  const isLoopback = localHosts.has(databaseHost);
  if (isProduction && isLoopback) {
    throw new Error("Production reset refused: DATABASE_URL points to a loopback host, not production.");
  }
  if (isLocal && !isLoopback) {
    throw new Error("Local reset refused: DATABASE_URL is not a loopback host.");
  }
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal. Password input is intentionally hidden.");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    const target = await client.query(
      "select id, role, status from users where lower(email) = $1",
      [email],
    );
    const account = target.rows[0];
    if (!account) throw new Error(`No account was found for ${email}.`);
    if (account.role !== "admin") throw new Error(`${email} is not an administrator account.`);
    if (account.status !== "active") throw new Error(`${email} is not active; reset refused.`);

    console.log(`Target: ${isProduction ? "production" : "local"} administrator ${email}.`);
    if (isProduction) {
      const confirmation = await askLine("Type RESET PRODUCTION to continue: ");
      if (confirmation !== "RESET PRODUCTION") throw new Error("Confirmation did not match; no changes were made.");
    } else {
      const confirmation = await askLine("Type RESET LOCAL to continue: ");
      if (confirmation !== "RESET LOCAL") throw new Error("Confirmation did not match; no changes were made.");
    }

    const password = await askSecret("New password (hidden): ");
    const passwordError = validatePassword(password);
    if (passwordError) throw new Error(passwordError);
    const confirmation = await askSecret("Confirm new password (hidden): ");
    if (password !== confirmation) throw new Error("Passwords did not match; no changes were made.");

    const passwordHash = await hashPassword(password);
    await client.query("begin");
    await client.query(`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `);
    const passwordMigration = path.join(process.cwd(), "supabase", "migrations", "0002_password_change_required.sql");
    if (!fs.existsSync(passwordMigration)) {
      throw new Error("The mandatory password-change migration is missing. Run this command from the platform project directory.");
    }
    await client.query(fs.readFileSync(passwordMigration, "utf8"));
    await client.query(
      "insert into schema_migrations (name) values ($1) on conflict do nothing",
      ["0002_password_change_required"],
    );
    const locked = await client.query(
      "select id, role, status from users where id = $1 for update",
      [account.id],
    );
    const current = locked.rows[0];
    if (!current || current.role !== "admin" || current.status !== "active") {
      throw new Error("The administrator account changed while resetting; no changes were made.");
    }

    await client.query(
      "update users set password_hash = $2, must_change_password = true, updated_at = now() where id = $1",
      [account.id, passwordHash],
    );
    await client.query("delete from auth_sessions where user_id = $1", [account.id]);
    await client.query("delete from auth_throttle where key = $1", [`email:${email}`]);
    await client.query(
      `insert into audit_logs (actor_id, actor_role, action, entity_type, entity_id, detail)
       values (null, 'system', 'admin.password_reset', 'user', $1, $2::jsonb)`,
      [account.id, JSON.stringify({
        method: "secure_cli",
        target: isProduction ? "production" : "local",
        force_password_change: true,
      })],
    );
    await client.query("commit");
    console.log(`Password reset completed for ${email}. Existing sessions were revoked.`);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error("Admin password reset failed:", error instanceof Error ? error.message : "Unknown error.");
  process.exitCode = 1;
});
