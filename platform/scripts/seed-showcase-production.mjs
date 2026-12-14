#!/usr/bin/env node
/**
 * Explicit, additive production seeder for the presentation-only showcase set.
 *
 * This is intentionally separate from seed-showcase.mjs, whose local-only guard
 * remains in force. No existing listing is updated or deleted. Each newly
 * created demo manager receives a random temporary password and must change it
 * on first sign-in; the credentials file is private and never printed.
 *
 * Usage (only after independently verifying Vercel Production's Neon target):
 *   npm run seed:showcase:production -- --allow-production \
 *     --expected-neon-host ep-example.us-east-2.aws.neon.tech \
 *     --env-file .env.production.local
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { hashPassword, root } from "./_shared.mjs";
import { listings, managers } from "./showcase-data.mjs";

class SeedSafetyError extends Error {}

const args = process.argv.slice(2);
const flagValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const envFile = flagValue("--env-file") ?? ".env.production.local";
const expectedHost = (flagValue("--expected-neon-host") ?? "").trim().toLowerCase();

function readPrivateEnvFile(name) {
  const file = path.resolve(root, name);
  if (!file.startsWith(`${root}${path.sep}`)) {
    throw new SeedSafetyError("The environment file must be inside the platform directory.");
  }
  if (!fs.existsSync(file)) throw new SeedSafetyError("The selected private environment file was not found.");
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

function verifyTarget() {
  if (!args.includes("--allow-production")) {
    throw new SeedSafetyError("Refusing to write to any production database without --allow-production.");
  }
  if (!expectedHost || !expectedHost.endsWith(".neon.tech") || expectedHost.includes("/")) {
    throw new SeedSafetyError("Pass the independently verified Neon endpoint hostname with --expected-neon-host.");
  }
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    throw new SeedSafetyError("The selected Vercel environment is not Production.");
  }
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw || raw === "[SENSITIVE]" || raw.includes("[SENSITIVE]")) {
    throw new SeedSafetyError("DATABASE_URL is missing or redacted; no connection was attempted.");
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new SeedSafetyError("DATABASE_URL is not a valid PostgreSQL URL; no connection was attempted.");
  }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    throw new SeedSafetyError("DATABASE_URL is not a PostgreSQL URL; no connection was attempted.");
  }
  if (parsed.hostname.toLowerCase() !== expectedHost) {
    throw new SeedSafetyError("DATABASE_URL does not match --expected-neon-host; no database write was attempted.");
  }
  if (parsed.searchParams.get("sslmode")?.toLowerCase() === "disable") {
    throw new SeedSafetyError("SSL is disabled in DATABASE_URL; refusing the production connection.");
  }
  return raw;
}

async function assertSchemaReady(client) {
  const required = await client.query(
    `select table_name, column_name from information_schema.columns
      where table_schema = 'public' and (
        (table_name = 'hostels' and column_name in ('is_demo','archived_at')) or
        (table_name = 'users' and column_name = 'must_change_password') or
        (table_name = 'payments' and column_name in ('provider','status'))
      )`,
  );
  const found = new Set(required.rows.map((row) => `${row.table_name}.${row.column_name}`));
  for (const name of [
    "hostels.is_demo",
    "hostels.archived_at",
    "users.must_change_password",
    "payments.provider",
    "payments.status",
  ]) {
    if (!found.has(name)) {
      throw new SeedSafetyError("The showcase schema is not deployed yet. Deploy and verify the app migration before seeding.");
    }
  }
  const demoStatusGuard = await client.query(
    "select 1 from pg_constraint where conrelid = 'payments'::regclass and conname = 'payments_demo_provider_status_check'",
  );
  const demoFinanceGuards = await client.query(
    `select tgname from pg_trigger
      where not tgisinternal and tgname = any($1::text[])`,
    [[
      "payments_demo_listing_provider_guard",
      "manager_compensations_demo_guard",
      "ambassador_commissions_demo_guard",
      "ledger_entries_demo_guard",
      "refunds_demo_guard",
    ]],
  );
  if (demoStatusGuard.rows.length !== 1 || demoFinanceGuards.rows.length !== 5) {
    throw new SeedSafetyError("The no-money demo safeguards are incomplete. Deploy and verify the app migration before seeding.");
  }
}

async function ensureManager(client, manager, generatedCredentials) {
  const found = await client.query(
    "select id, role, status from users where lower(email) = $1 for update",
    [manager.email],
  );
  let user = found.rows[0];
  if (user && user.role !== "manager") {
    throw new SeedSafetyError(`${manager.email} already belongs to a non-manager account; nothing was changed.`);
  }
  if (user && user.status !== "active") {
    throw new SeedSafetyError(`${manager.email} is not active; refusing to attach demo listings.`);
  }

  if (!user) {
    // The prefix guarantees the normal first-login policy (letters + digits)
    // while the random suffix retains ample entropy.
    const password = `D3m0-${crypto.randomBytes(30).toString("base64url")}`;
    const inserted = await client.query(
      `insert into users (role, full_name, email, password_hash, status, email_verified_at, must_change_password)
       values ('manager', $1, $2, $3, 'active', null, true) returning id, role, status`,
      [manager.name, manager.email, await hashPassword(password)],
    );
    user = inserted.rows[0];
    generatedCredentials.push({ name: manager.name, email: manager.email, password });
  }

  await client.query(
    `insert into hostel_managers (user_id, business_name)
     values ($1, $2) on conflict (user_id) do nothing`,
    [user.id, manager.name],
  );
  return user.id;
}

async function campusIdFor(client, campus) {
  const result = await client.query(
    `select c.id from campuses c join universities u on u.id = c.university_id
      where upper(u.short_name) = upper($1) and lower(c.name) = lower($2)
        and c.is_active and u.is_active`,
    [campus.university, campus.name],
  );
  if (!result.rows[0]) {
    throw new SeedSafetyError(`Required directory campus ${campus.university} · ${campus.name} is missing. No listings were added.`);
  }
  return result.rows[0].id;
}

async function seedListing(client, listing, managerIds) {
  const existing = await client.query(
    "select id, manager_id, is_demo from hostels where slug = $1 for update",
    [listing.slug],
  );
  const row = existing.rows[0];
  if (row) {
    if (!row.is_demo) {
      throw new SeedSafetyError(`Slug ${listing.slug} already belongs to a non-demo listing; it was left untouched.`);
    }
    if (row.manager_id !== managerIds.get(listing.manager)) {
      throw new SeedSafetyError(`Demo slug ${listing.slug} belongs to another manager; it was left untouched.`);
    }
    console.log(`Preserved existing demo listing and manager edits: ${listing.name}`);
    return false;
  }

  const campusId = await campusIdFor(client, listing.campus);
  const imagePath = path.join(root, "scripts", "fixtures", "showcase-hostels", listing.photo);
  let image;
  try {
    image = fs.readFileSync(imagePath);
  } catch {
    throw new SeedSafetyError(`Bundled showcase photo is missing: ${listing.photo}. No listings were added.`);
  }
  if (
    image.length === 0 || image.length > 4 * 1024 * 1024 ||
    image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff
  ) {
    throw new SeedSafetyError(`Bundled showcase photo is not a valid JPEG: ${listing.photo}. No listings were added.`);
  }

  const inserted = await client.query(
    `insert into hostels (manager_id, campus_id, name, slug, description, address, area, city,
                          distance_from_campus_km, security_information, facilities, house_rules,
                          check_in_information, is_demo, status, verification_notes, reviewed_at, approved_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,'approved',
             'DEMO: illustrative fixture details and photos; not a real or verified hostel.', now(), now())
     returning id`,
    [
      managerIds.get(listing.manager),
      campusId,
      listing.name,
      listing.slug,
      listing.description,
      listing.address,
      listing.area,
      listing.city,
      listing.distance,
      listing.security,
      listing.facilities,
      listing.houseRules,
      listing.checkIn,
    ],
  );
  const hostelId = inserted.rows[0].id;

  await client.query(
    `insert into hostel_photos (hostel_id, mime_type, data, caption, sort_order, byte_size)
     values ($1, 'image/jpeg', $2, $3, 0, $4)`,
    [hostelId, image, `${listing.caption} — illustrative demo photo`, image.length],
  );

  const category = await client.query(
    `insert into room_categories (hostel_id, name, occupancy, price_minor, billing_period,
                                  total_rooms, available_rooms, reservation_slots)
     values ($1,$2,$3,$4,'year',$5,$5,$5) returning id`,
    [hostelId, listing.room.name, listing.room.occupancy, listing.room.priceMinor, listing.room.rooms],
  );
  for (let number = 1; number <= listing.room.rooms; number += 1) {
    await client.query(
      "insert into room_inventory (room_category_id, room_number, status) values ($1, $2, 'available')",
      [category.rows[0].id, `${listing.slug.slice(0, 3).toUpperCase()}-${String(number).padStart(2, "0")}`],
    );
  }

  console.log(`Added clearly labelled demo inventory: ${listing.name}`);
  return true;
}

function saveCredentials(credentials) {
  if (credentials.length === 0) return null;
  const directory = path.join(root, ".private");
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(directory, 0o700); } catch { /* ACLs vary by platform. */ }
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const file = path.join(directory, `showcase-managers-${stamp}-${crypto.randomBytes(4).toString("hex")}.txt`);
  const content = [
    "PRIVATE — temporary Production showcase manager credentials",
    "Change each password on first sign-in. Do not commit or forward this file.",
    "These are demonstration accounts; the @hostelghana.test addresses do not receive email.",
    "",
    ...credentials.flatMap((entry) => [entry.name, `Email: ${entry.email}`, `Temporary password: ${entry.password}`, ""]),
  ].join("\n");
  fs.writeFileSync(file, content, { encoding: "utf8", mode: 0o600, flag: "wx" });
  try { fs.chmodSync(file, 0o600); } catch { /* ACLs vary by platform. */ }
  return file;
}

let client;
let credentialsFile = null;
try {
  if (!process.env.DATABASE_URL) readPrivateEnvFile(envFile);
  const connectionString = verifyTarget();
  client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();
  await assertSchemaReady(client);

  await client.query("begin");
  const managerIds = new Map();
  const generatedCredentials = [];
  for (const manager of managers) {
    managerIds.set(manager.email, await ensureManager(client, manager, generatedCredentials));
  }

  let added = 0;
  for (const listing of listings) {
    if (await seedListing(client, listing, managerIds)) added += 1;
  }

  // Save credentials before commit so a filesystem failure rolls back account
  // creation instead of leaving the user without the one-time passwords.
  credentialsFile = saveCredentials(generatedCredentials);
  await client.query("commit");
  console.log(`Production showcase seeding finished: ${added} new demo listings added; existing listings were preserved.`);
  if (credentialsFile) console.log("New manager credentials were written to a private, git-ignored file in platform/.private/.");
  else console.log("Existing manager accounts and passwords were left unchanged; no credentials were generated.");
} catch (error) {
  if (client) await client.query("rollback").catch(() => {});
  if (credentialsFile) fs.unlinkSync(credentialsFile);
  if (error instanceof SeedSafetyError) {
    console.error("Production showcase seed stopped:", error.message);
  } else {
    console.error("Production showcase seed failed. The database transaction was rolled back; no secret values were printed.");
  }
  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => {});
}
