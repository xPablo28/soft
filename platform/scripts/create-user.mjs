#!/usr/bin/env node
/**
 * Create an operational account (manager, ambassador, support or admin).
 *
 * Students register themselves. Managers normally self-register too; this
 * script exists for creating staff and for seeding test managers quickly.
 *
 * Usage:
 *   npm run manager:create -- --name "Kofi Mensah" --email kofi@example.com --password '…'
 *   npm run ambassador:create -- --name "Ama" --email ama@example.com --password '…' --university ATU
 */
import pg from "pg";
import { loadEnv, connectionString, hashPassword } from "./_shared.mjs";

loadEnv();

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

const role = flag("--role") ?? "manager";
const email = (flag("--email") ?? "").trim().toLowerCase();
const fullName = flag("--name") ?? "";
const password = flag("--password") ?? "";
const universityCode = flag("--university");
const phone = flag("--phone");

const ALLOWED = new Set(["manager", "ambassador", "support", "admin"]);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!ALLOWED.has(role)) fail(`Unknown role "${role}". Use manager, ambassador, support or admin.`);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Provide a valid --email.");
if (fullName.trim().length < 3) fail("Provide a full name with --name.");
if (password.length < 10) fail("Use a password of at least 10 characters.");

const client = new pg.Client({ connectionString: connectionString() });
try {
  await client.connect();
  const existing = await client.query("select 1 from users where lower(email) = $1", [email]);
  if (existing.rows.length > 0) fail("An account with that email already exists.");

  const hash = await hashPassword(password);
  await client.query("begin");
  const inserted = await client.query(
    `insert into users (role, full_name, email, phone, password_hash, status, email_verified_at)
     values ($1,$2,$3,$4,$5,'active',now()) returning id`,
    [role, fullName.trim(), email, phone, hash],
  );
  const userId = inserted.rows[0].id;

  if (role === "manager") {
    await client.query("insert into hostel_managers (user_id, business_name) values ($1,$2)", [userId, fullName.trim()]);
  }
  if (role === "ambassador") {
    if (!universityCode) {
      await client.query("rollback");
      fail("Ambassadors need --university with the university short name (e.g. ATU).");
    }
    const university = await client.query("select id, short_name from universities where upper(short_name) = upper($1)", [
      universityCode,
    ]);
    if (university.rows.length === 0) {
      await client.query("rollback");
      fail(`No university with short name "${universityCode}". Run npm run seed first.`);
    }
    const token = universityCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    const kind = `ambassador:${token}`;
    await client.query(
      "insert into reference_sequences (kind, year, last_value) values ($1,$2,0) on conflict (kind) do nothing",
      [kind, new Date().getUTCFullYear()],
    );
    const sequence = await client.query("select last_value from reference_sequences where kind = $1 for update", [kind]);
    const next = (sequence.rows[0]?.last_value ?? 0) + 1;
    await client.query("update reference_sequences set last_value = $2, year = $3 where kind = $1", [
      kind,
      next,
      new Date().getUTCFullYear(),
    ]);
    const reference = `AMB-${token}-${String(next).padStart(3, "0")}`;
    const rate = await client.query("select value from platform_settings where key = 'ambassador_commission'");
    const amount = Number(rate.rows[0]?.value?.amount_minor ?? 1500);
    await client.query(
      `insert into ambassadors (user_id, ambassador_ref, university_id, referral_code, commission_rate_minor)
       values ($1,$2,$3,$4,$5)`,
      [userId, reference, university.rows[0].id, reference, amount],
    );
    console.log("Ambassador reference:", reference);
  }
  await client.query("commit");
  console.log(`Created ${role}: ${email}`);
  console.log("Sign in at", `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001"}${role === "admin" || role === "support" ? "/admin/login" : "/login"}`);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
