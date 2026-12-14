#!/usr/bin/env node
/**
 * Seed five local showcase hostels with photos and bookable inventory.
 *
 * Existing listings are never overwritten, so manager-edited photos and details
 * survive repeated runs. This fixture is intentionally restricted to a local
 * database; it is not real inventory and must not be published to production.
 *
 * Usage: npm run seed:showcase [-- --manager-password 'a-long-local-password']
 * If the two demo manager accounts do not exist, the optional password is used
 * to create them. Existing accounts and passwords are left untouched.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { connectionString, hashPassword, loadEnv, root } from "./_shared.mjs";
import { listings, managers } from "./showcase-data.mjs";

loadEnv();
const args = process.argv.slice(2);
const flagValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const managerPassword = flagValue("--manager-password");
const connection = connectionString();

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
try {
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("Refusing to seed sample hostels in a production environment.");
  }
  const hostname = new URL(connection).hostname;
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error("Refusing to seed sample hostels outside a local database. Showcase records are not real inventory.");
  }
} catch (error) {
  console.error("Showcase seed stopped:", error instanceof Error ? error.message : error);
  process.exit(1);
}

if (managerPassword && managerPassword.length < 10) {
  console.error("Showcase seed stopped: the manager password must be at least 10 characters.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: connection });

async function ensureManager(manager) {
  const found = await client.query("select id, role, status from users where lower(email) = $1", [manager.email]);
  let user = found.rows[0];
  if (user && user.role !== "manager") {
    throw new Error(`${manager.email} exists with a non-manager role; refusing to reassign it.`);
  }
  if (user?.status === "suspended") {
    throw new Error(`${manager.email} is suspended; refusing to attach showcase listings to it.`);
  }
  if (!user) {
    if (!managerPassword) {
      throw new Error(
        `Missing ${manager.email}. Create both demo manager accounts first, or pass --manager-password to create missing accounts locally.`,
      );
    }
    const inserted = await client.query(
      `insert into users (role, full_name, email, password_hash, status, email_verified_at)
       values ('manager', $1, $2, $3, 'active', now()) returning id, role, status`,
      [manager.name, manager.email, await hashPassword(managerPassword)],
    );
    user = inserted.rows[0];
    console.log(`Created local demo manager account: ${manager.email}`);
  }

  await client.query(
    `insert into hostel_managers (user_id, business_name)
     values ($1, $2) on conflict (user_id) do nothing`,
    [user.id, manager.name],
  );
  return user.id;
}

async function campusIdFor(campus) {
  const result = await client.query(
    `select c.id
       from campuses c join universities u on u.id = c.university_id
      where upper(u.short_name) = upper($1) and lower(c.name) = lower($2) and c.is_active and u.is_active`,
    [campus.university, campus.name],
  );
  if (!result.rows[0]) {
    throw new Error(`Campus ${campus.university} · ${campus.name} was not found. Run npm run seed first.`);
  }
  return result.rows[0].id;
}

async function seedListing(listing, managerIds) {
  const existing = await client.query(
    "select id, manager_id, is_demo, verification_notes from hostels where slug = $1 for update",
    [listing.slug],
  );
  if (existing.rows[0]) {
    if (existing.rows[0].manager_id !== managerIds.get(listing.manager)) {
      throw new Error(`${listing.slug} already belongs to a different manager; leaving it untouched.`);
    }
    if (!existing.rows[0].is_demo) {
      if (existing.rows[0].verification_notes === "Local showcase fixture — sample details for development preview.") {
        await client.query(
          "update hostels set is_demo = true, verification_notes = $2 where id = $1",
          [existing.rows[0].id, "DEMO: illustrative showcase fixture, not a real or verified hostel."],
        );
      } else {
        throw new Error(`${listing.slug} already exists and is not marked as demo; leaving it untouched.`);
      }
    }
    console.log(`Kept existing demo listing and photos (no overwrite): ${listing.name}`);
    return;
  }

  const campusId = await campusIdFor(listing.campus);
  const imagePath = path.join(root, "scripts", "fixtures", "showcase-hostels", listing.photo);
  const image = fs.readFileSync(imagePath);
  if (image.length === 0 || image.length > 4 * 1024 * 1024 || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) {
    throw new Error(`Expected a valid JPEG under 4 MB: ${imagePath}`);
  }

  const inserted = await client.query(
    `insert into hostels (manager_id, campus_id, name, slug, description, address, area, city,
                          distance_from_campus_km, security_information, facilities, house_rules,
                          check_in_information, is_demo, status, verification_notes, reviewed_at, approved_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,'approved',$14,now(),now())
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
      "DEMO: illustrative showcase fixture, not a real or verified hostel.",
    ],
  );
  const hostelId = inserted.rows[0].id;

  await client.query(
    `insert into hostel_photos (hostel_id, mime_type, data, caption, sort_order, byte_size)
     values ($1, 'image/jpeg', $2, $3, 0, $4)`,
    [hostelId, image, listing.caption, image.length],
  );

  const category = await client.query(
    `insert into room_categories (hostel_id, name, occupancy, price_minor, billing_period,
                                  total_rooms, available_rooms, reservation_slots)
     values ($1,$2,$3,$4,'year',$5,$5,$5) returning id`,
    [hostelId, listing.room.name, listing.room.occupancy, listing.room.priceMinor, listing.room.rooms],
  );
  for (let room = 1; room <= listing.room.rooms; room += 1) {
    await client.query(
      "insert into room_inventory (room_category_id, room_number, status) values ($1, $2, 'available')",
      [category.rows[0].id, `${listing.slug.slice(0, 3).toUpperCase()}-${String(room).padStart(2, "0")}`],
    );
  }

  console.log(`Seeded local showcase listing: ${listing.name}`);
}

try {
  await client.connect();
  await client.query("begin");
  const managerIds = new Map();
  for (const manager of managers) managerIds.set(manager.email, await ensureManager(manager));
  for (const listing of listings) await seedListing(listing, managerIds);
  await client.query("commit");
  console.log(`Showcase seed complete: ${listings.length} approved local listings across ${managers.length} managers.`);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error("Showcase seed failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
