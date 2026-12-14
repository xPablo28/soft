#!/usr/bin/env node
/**
 * Securely provision an administrator account when it is absent. Passwords are
 * entered without echo and never appear in command-line arguments or logs.
 * A newly provisioned admin must choose a permanent password at first sign-in.
 *
 * Usage:
 *   npm run admin:bootstrap -- --email admin@example.com --production --env-file .env.production.local
 *   npm run admin:bootstrap -- --email admin@example.com --local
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

  const allowListValue = process.env.ADMIN_ALLOWED_EMAILS?.trim();
  const allowed = allowListValue && allowListValue !== "[SENSITIVE]"
    ? allowListValue.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean)
    : null;
  if (allowListValue === "[SENSITIVE]") {
    console.warn("ADMIN_ALLOWED_EMAILS was redacted by Vercel; privately verify that this address is on the production allow-list.");
  } else if (allowed?.length && !allowed.includes(email)) {
    throw new Error("ADMIN_ALLOWED_EMAILS is configured without this address; update the production allow-list before provisioning.");
  }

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
    throw new Error("Production provisioning refused: DATABASE_URL points to a loopback host, not production.");
  }
  if (isLocal && !isLoopback) {
    throw new Error("Local provisioning refused: DATABASE_URL is not a loopback host.");
  }
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal. Password input is intentionally hidden.");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  let transactionOpen = false;
  try {
    await client.connect();
    const existing = await client.query(
      "select id, role, status from users where lower(email) = $1",
      [email],
    );
    if (existing.rows[0]) {
      const account = existing.rows[0];
      if (account.role === "admin" && account.status === "active") {
        throw new Error(`An active administrator already exists for ${email}; use the secure reset command instead.`);
      }
      throw new Error(`An account already exists for ${email} (role: ${account.role}, status: ${account.status}); refusing to replace it.`);
    }

    const fullName = (await askLine("Full name for the new administrator: ")).trim();
    if (fullName.length < 3) throw new Error("Enter a full name of at least 3 characters.");
    console.log(`Target: ${isProduction ? "production" : "local"} database; new administrator ${email}.`);
    const confirmationPhrase = isProduction ? "CREATE PRODUCTION ADMIN" : "CREATE LOCAL ADMIN";
    const confirmation = await askLine(`Type ${confirmationPhrase} to continue: `);
    if (confirmation !== confirmationPhrase) throw new Error("Confirmation did not match; no changes were made.");

    const password = await askSecret("Temporary password (hidden): ");
    const passwordError = validatePassword(password);
    if (passwordError) throw new Error(passwordError);
    const passwordConfirmation = await askSecret("Confirm temporary password (hidden): ");
    if (password !== passwordConfirmation) throw new Error("Passwords did not match; no changes were made.");
    const passwordHash = await hashPassword(password);

    await client.query("begin");
    transactionOpen = true;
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
      "select id, role, status from users where lower(email) = $1 for update",
      [email],
    );
    if (locked.rows[0]) {
      throw new Error("An account was created while provisioning; transaction rolled back without changes.");
    }

    const inserted = await client.query(
      `insert into users (
         role, full_name, email, password_hash, status, email_verified_at,
         must_change_password, updated_at
       ) values ('admin', $1, $2, $3, 'active', now(), true, now()) returning id`,
      [fullName, email, passwordHash],
    );
    const userId = inserted.rows[0].id;
    await client.query("delete from auth_throttle where key = $1", [`email:${email}`]);
    await client.query(
      `insert into audit_logs (actor_id, actor_role, action, entity_type, entity_id, detail)
       values (null, 'system', 'admin.account_provisioned', 'user', $1, $2::jsonb)`,
      [userId, JSON.stringify({
        method: "secure_cli",
        target: isProduction ? "production" : "local",
        force_password_change: true,
      })],
    );
    await client.query("commit");
    transactionOpen = false;
    console.log(`Administrator account provisioned for ${email}.`);
    console.log("The first sign-in is restricted to choosing a permanent password.");
  } catch (error) {
    if (transactionOpen) await client.query("rollback").catch(() => {});
    console.error("Admin provisioning failed:", error instanceof Error ? error.message : "Unknown error.");
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error("Admin provisioning failed:", error instanceof Error ? error.message : "Unknown error.");
  process.exitCode = 1;
});
