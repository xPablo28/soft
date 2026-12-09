#!/usr/bin/env node
/**
 * Seed the university directory and a development administrator.
 *
 * The directory is real reference data: Accra Technical University, University
 * of Ghana (main and City campuses), University of Professional Studies Accra
 * and KNUST. No hostels, reviews or statistics are seeded: listings only exist
 * when a manager creates one and staff approve it.
 *
 * Usage: npm run seed [-- --admin you@example.com --password 'a-long-password']
 */
import pg from "pg";
import { loadEnv, hashPassword } from "./_shared.mjs";

loadEnv();

const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5434/postgres";
const args = process.argv.slice(2);
const value = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};

const UNIVERSITIES = [
  {
    name: "Accra Technical University",
    short_name: "ATU",
    city: "Accra",
    region: "Greater Accra",
    description: "Technical university in the centre of Accra, near the Kwame Nkrumah Interchange.",
    latitude: 5.5558,
    longitude: -0.2074,
    campuses: [{ name: "Main Campus", address: "Barnes Road, Accra", latitude: 5.5558, longitude: -0.2074 }],
  },
  {
    name: "University of Ghana",
    short_name: "UG",
    city: "Accra",
    region: "Greater Accra",
    description: "Ghana's oldest university, based at Legon with additional campuses across Accra.",
    latitude: 5.6505,
    longitude: -0.1869,
    campuses: [
      { name: "Legon (Main Campus)", address: "Legon, Accra", latitude: 5.6505, longitude: -0.1869 },
      { name: "City Campus", address: "Korle Bu Road, Accra", latitude: 5.5472, longitude: -0.2186 },
    ],
  },
  {
    name: "University of Professional Studies, Accra",
    short_name: "UPSA",
    city: "Accra",
    region: "Greater Accra",
    description: "Professional and business-focused university at Madina, Accra.",
    latitude: 5.6487,
    longitude: -0.1741,
    campuses: [{ name: "Madina Campus", address: "Plot 100, Legon-Madina Road", latitude: 5.6487, longitude: -0.1741 }],
  },
  {
    name: "Kwame Nkrumah University of Science and Technology",
    short_name: "KNUST",
    city: "Kumasi",
    region: "Ashanti",
    description: "Science and technology university in Kumasi, the largest in the Ashanti Region.",
    latitude: 6.6745,
    longitude: -1.5716,
    campuses: [{ name: "Main Campus", address: "University Road, Kumasi", latitude: 6.6745, longitude: -1.5716 }],
  },
];

const client = new pg.Client({ connectionString: url });
try {
  await client.connect();

  for (const university of UNIVERSITIES) {
    const existing = await client.query("select id from universities where lower(name) = lower($1)", [university.name]);
    let universityId = existing.rows[0]?.id;
    if (!universityId) {
      const inserted = await client.query(
        `insert into universities (name, short_name, city, region, description, latitude, longitude)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [
          university.name,
          university.short_name,
          university.city,
          university.region,
          university.description,
          university.latitude,
          university.longitude,
        ],
      );
      universityId = inserted.rows[0].id;
      console.log("Created university", university.name);
    }
    for (const campus of university.campuses) {
      const found = await client.query("select id from campuses where university_id = $1 and lower(name) = lower($2)", [
        universityId,
        campus.name,
      ]);
      if (found.rows.length === 0) {
        await client.query(
          `insert into campuses (university_id, name, address, latitude, longitude) values ($1,$2,$3,$4,$5)`,
          [universityId, campus.name, campus.address, campus.latitude, campus.longitude],
        );
        console.log("  campus:", campus.name);
      }
    }
  }

  const adminEmail = (value("--admin") ?? process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = value("--password") ?? process.env.SEED_ADMIN_PASSWORD ?? "";
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 10) throw new Error("The administrator password must be at least 10 characters.");
    const existing = await client.query("select id from users where lower(email) = $1", [adminEmail]);
    if (existing.rows.length > 0) {
      console.log("Administrator already exists:", adminEmail);
    } else {
      await client.query(
        `insert into users (role, full_name, email, password_hash, status, email_verified_at)
         values ('admin', $1, $2, $3, 'active', now())`,
        [value("--name") ?? "Platform Administrator", adminEmail, await hashPassword(adminPassword)],
      );
      console.log("Created administrator:", adminEmail);
    }
  } else {
    console.log("No administrator created. Use --admin you@example.com --password '…' to create one.");
  }

  const counts = await client.query(
    `select (select count(*) from universities)::int as universities, (select count(*) from campuses)::int as campuses`,
  );
  console.log(`Directory now has ${counts.rows[0].universities} universities and ${counts.rows[0].campuses} campuses.`);
} catch (error) {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
