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

const managers = [
  { name: "Kwame Mensah", email: "kwame@hostelghana.test" },
  { name: "Abena Osei", email: "abena@hostelghana.test" },
];

const listings = [
  {
    name: "Adom Hostel",
    slug: "adom-hostel",
    manager: "kwame@hostelghana.test",
    campus: { university: "UG", name: "Legon (Main Campus)" },
    description:
      "A quiet, walled hostel five minutes' walk from the Legon gate. Rooms come with a study desk, a wardrobe and a ceiling fan, and the compound has a borehole and a standby generator so water and power stay on during outages.",
    address: "14 Boundary Road, East Legon",
    area: "East Legon",
    city: "Accra",
    distance: "0.80",
    security: "The hostel has a walled compound and a gated entrance.",
    facilities: ["Water tank", "Study room", "Backup power", "Security gate"],
    houseRules: "Keep shared spaces clean and observe quiet hours in the evening.",
    checkIn: "Contact the hostel manager to arrange check-in before arrival.",
    photo: "adom-hostel.jpg",
    caption: "Front of the hostel and the gate",
    room: { name: "Shared room (2 people)", occupancy: 2, priceMinor: 180000, rooms: 10 },
  },
  {
    name: "Legon View Lodge",
    slug: "legon-view-lodge",
    manager: "kwame@hostelghana.test",
    campus: { university: "UG", name: "Legon (Main Campus)" },
    description:
      "Close to the Madina trotro station, which makes the run to Legon easy. Rooms are simple and clean, and the price includes water and electricity. Popular with first-year students who want to be near transport.",
    address: "8 Madina Market Road",
    area: "Madina",
    city: "Accra",
    distance: "2.40",
    security: "The property has a gated entrance. Ask the manager about current security arrangements.",
    facilities: ["Water included", "Electricity included", "Shared kitchen", "Security gate"],
    houseRules: "Respect other residents and keep noise to a minimum at night.",
    checkIn: "Contact the hostel manager to arrange check-in before arrival.",
    photo: "legon-view-lodge.jpg",
    caption: "The courtyard and rooms",
    room: { name: "Shared room (2 people)", occupancy: 2, priceMinor: 160000, rooms: 8 },
  },
  {
    name: "Tesano Gardens Hostel",
    slug: "tesano-gardens-hostel",
    manager: "kwame@hostelghana.test",
    campus: { university: "ATU", name: "Main Campus" },
    description:
      "A newer block near ATU with a tiled compound, a study room on the ground floor and reliable water storage. Rooms are self-contained and the building is fenced with a gate that is locked at night.",
    address: "3 Tesano Gardens Close",
    area: "Tesano",
    city: "Accra",
    distance: "1.50",
    security: "The compound is fenced and the gate is locked at night.",
    facilities: ["Study room", "Water tank", "Private bathroom", "Gated compound"],
    houseRules: "Observe the posted quiet hours and keep the shared areas tidy.",
    checkIn: "Contact the hostel manager to arrange check-in before arrival.",
    photo: "tesano-gardens-hostel.jpg",
    caption: "The hostel block from the road",
    room: { name: "Single room, self-contained", occupancy: 1, priceMinor: 380000, rooms: 9 },
  },
  {
    name: "Kumasi Central Students' Lodge",
    slug: "kumasi-central-students-lodge",
    manager: "abena@hostelghana.test",
    campus: { university: "KNUST", name: "Main Campus" },
    description:
      "A purpose-built student lodge in Ayeduase, a short walk from the KNUST campus gate. It has a large shared kitchen, a reading room and a laundry line at the back of the compound.",
    address: "22 Ayeduase Road",
    area: "Ayeduase",
    city: "Kumasi",
    distance: "0.60",
    security: "Contact the manager for current details about the lodge's security arrangements.",
    facilities: ["Shared kitchen", "Reading room", "Laundry area", "Water tank"],
    houseRules: "Keep the kitchen and reading room clean for other residents.",
    checkIn: "Contact the hostel manager to arrange check-in before arrival.",
    photo: "kumasi-central-students-lodge.jpg",
    caption: "The veranda and forecourt",
    room: { name: "Single room, shared bathroom", occupancy: 1, priceMinor: 220000, rooms: 14 },
  },
  {
    name: "Madina Transit Hostel",
    slug: "madina-transit-hostel",
    manager: "abena@hostelghana.test",
    campus: { university: "UPSA", name: "Madina Campus" },
    description:
      "A simple, affordable block on the Madina road with easy access to UPSA and the city. Rent is charged by the year and covers water, electricity and a shared kitchen.",
    address: "5 Madina Zongo Junction Road",
    area: "Madina",
    city: "Accra",
    distance: "3.10",
    security: "Ask the manager about current security arrangements before booking.",
    facilities: ["Shared kitchen", "Water included", "Electricity included", "Water tank"],
    houseRules: "Respect shared spaces and observe quiet hours at night.",
    checkIn: "Contact the hostel manager to arrange check-in before arrival.",
    photo: "madina-transit-hostel.jpg",
    caption: "The compound and water tank",
    room: { name: "Shared room (3 people)", occupancy: 3, priceMinor: 135000, rooms: 9 },
  },
];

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
  const existing = await client.query("select id, manager_id from hostels where slug = $1 for update", [listing.slug]);
  if (existing.rows[0]) {
    if (existing.rows[0].manager_id !== managerIds.get(listing.manager)) {
      throw new Error(`${listing.slug} already belongs to a different manager; leaving it untouched.`);
    }
    console.log(`Kept existing listing and photos (no overwrite): ${listing.name}`);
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
                          check_in_information, status, verification_notes, reviewed_at, approved_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'approved',
             'Local showcase fixture — sample details for development preview.', now(), now())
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
