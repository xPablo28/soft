#!/usr/bin/env node
/**
 * Verify that the production schema can initialize an empty PostgreSQL database.
 * Running it twice also checks the migration remains safe to re-apply.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase/migrations");
const migrations = fs.readdirSync(migrationsDir)
  .filter((file) => /^\d+_[a-z0-9_]+\.sql$/i.test(file))
  .sort()
  .map((file) => fs.readFileSync(path.join(migrationsDir, file), "utf8"));
const database = new PGlite();

await database.waitReady;
try {
  for (const migration of migrations) await database.exec(migration);
  for (const migration of migrations) await database.exec(migration);

  const tables = await database.query(`
    select table_name
      from information_schema.tables
     where table_schema = 'public'
       and table_name = any($1::text[])
  `, [["users", "universities", "campuses", "hostels", "room_categories"]]);
  assert.equal(tables.rows.length, 5, "core marketplace tables should exist after a fresh migration");

  const campusForeignKey = await database.query(`
    select 1
      from pg_constraint
     where conrelid = 'student_universities'::regclass
       and conname = 'student_universities_campus_id_fkey'
  `);
  assert.equal(campusForeignKey.rows.length, 1, "student university campus reference should be installed");

  const passwordChangeFlag = await database.query(`
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'users'
       and column_name = 'must_change_password'
  `);
  assert.equal(passwordChangeFlag.rows.length, 1, "forced password-change state should exist on users");

  const demoColumns = await database.query(`
    select column_name
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'hostels'
       and column_name = any($1::text[])
  `, [["is_demo", "archived_at"]]);
  assert.equal(demoColumns.rows.length, 2, "demo identification and history-preserving archive state should exist");

  const demoPaymentChecks = await database.query(`
    select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
     where conrelid = 'payments'::regclass
       and conname = any($1::text[])
  `, [["payments_provider_check", "payments_status_check", "payments_demo_provider_status_check"]]);
  assert.equal(demoPaymentChecks.rows.length, 3, "payment provider and status safeguards should exist");
  assert.match(demoPaymentChecks.rows.find((row) => row.conname === "payments_provider_check").definition, /demo/);
  assert.match(demoPaymentChecks.rows.find((row) => row.conname === "payments_status_check").definition, /demo/);
  const demoStatusGuard = demoPaymentChecks.rows.find((row) => row.conname === "payments_demo_provider_status_check").definition;
  assert.match(demoStatusGuard, /provider = 'demo'/);
  assert.match(demoStatusGuard, /status <> 'demo'/);

  const demoFinanceGuards = await database.query(`
    select tgname
      from pg_trigger
     where not tgisinternal
       and tgname = any($1::text[])
  `, [[
    "payments_demo_listing_provider_guard",
    "manager_compensations_demo_guard",
    "ambassador_commissions_demo_guard",
    "ledger_entries_demo_guard",
    "refunds_demo_guard",
  ]]);
  assert.equal(demoFinanceGuards.rows.length, 5, "demo provider, refund, compensation, commission and ledger guards should exist");

  const users = await database.query(`
    insert into users (role, full_name, email) values
      ('manager', 'Demo Guard Manager', 'demo-guard-manager@example.test'),
      ('student', 'Demo Guard Student', 'demo-guard-student@example.test'),
      ('ambassador', 'Demo Guard Ambassador', 'demo-guard-ambassador@example.test')
    returning id, role
  `);
  const managerId = users.rows.find((row) => row.role === "manager").id;
  const studentId = users.rows.find((row) => row.role === "student").id;
  const ambassadorId = users.rows.find((row) => row.role === "ambassador").id;
  const hostel = await database.query(
    `insert into hostels (manager_id, name, slug, area, is_demo, status)
     values ($1, 'Guard Demo Hostel', 'guard-demo-hostel', 'Test Area', true, 'approved') returning id`,
    [managerId],
  );
  const hostelId = hostel.rows[0].id;
  const category = await database.query(
    `insert into room_categories (hostel_id, name, occupancy, price_minor, total_rooms, available_rooms, reservation_slots)
     values ($1, 'Demo room', 1, 100000, 1, 1, 1) returning id`,
    [hostelId],
  );
  const categoryId = category.rows[0].id;
  const booking = await database.query(
    `insert into bookings (booking_ref, student_id, hostel_id, room_category_id, accommodation_start,
                           accommodation_end, billing_period, total_minor, status)
     values ('DEMO-GUARD-BOOKING', $1, $2, $3, '2030-01-01', '2030-01-31', 'month', 100000, 'confirmed')
     returning id`,
    [studentId, hostelId, categoryId],
  );
  const bookingId = booking.rows[0].id;
  const payment = await database.query(
    `insert into payments (transaction_ref, provider, purpose, student_id, booking_id, amount_minor, status)
     values ('DEMO-GUARD-PAYMENT', 'demo', 'booking', $1, $2, 100000, 'demo') returning id`,
    [studentId, bookingId],
  );
  const paymentId = payment.rows[0].id;
  const reservation = await database.query(
    `insert into reservations (reservation_ref, student_id, hostel_id, room_category_id, package_code,
                              package_days, amount_minor, platform_share_minor, manager_compensation_minor,
                              start_date, expiry_date, student_accepted_terms_at, status)
     values ('DEMO-GUARD-RESERVATION', $1, $2, $3, 'one_month', 30, 28000, 0, 0,
             '2030-01-01', '2030-01-31', now(), 'awaiting_manager') returning id`,
    [studentId, hostelId, categoryId],
  );
  const reservationId = reservation.rows[0].id;

  await assert.rejects(
    database.query(
      `insert into payments (transaction_ref, provider, purpose, student_id, booking_id, amount_minor, status)
       values ('DEMO-GUARD-PAID', 'demo', 'booking', $1, $2, 100000, 'paid')`,
      [studentId, bookingId],
    ),
    /payments_demo_provider_status_check/,
    "demo provider payments must never enter the paid state",
  );
  await assert.rejects(
    database.query(
      `insert into payments (transaction_ref, provider, purpose, student_id, booking_id, amount_minor, status)
       values ('DEMO-GUARD-REAL-PROVIDER', 'paystack', 'booking', $1, $2, 100000, 'initialized')`,
      [studentId, bookingId],
    ),
    /Demo listings must use the demo payment provider/,
    "demo listings must not use a real payment provider",
  );
  await assert.rejects(
    database.query(
      `insert into refunds (refund_ref, payment_id, amount_minor, reason)
       values ('DEMO-GUARD-REFUND', $1, 10000, 'No refund for demo data')`,
      [paymentId],
    ),
    /Demo checkouts cannot create refunds/,
    "demo checkouts must not create refunds",
  );
  await assert.rejects(
    database.query(
      `insert into manager_compensations (compensation_ref, manager_id, hostel_id, reservation_id, amount_minor, period)
       values ('DEMO-GUARD-COMPENSATION', $1, $2, $3, 14000, 'one month')`,
      [managerId, hostelId, reservationId],
    ),
    /Demo reservations cannot create manager compensation/,
    "demo reservations must not create manager compensation",
  );
  await assert.rejects(
    database.query(
      `insert into ledger_entries (entry_ref, category, direction, amount_minor, payment_id)
       values ('DEMO-GUARD-LEDGER', 'reservation_fee', 'credit', 10000, $1)`,
      [paymentId],
    ),
    /Demo records cannot create real-money ledger entries/,
    "demo payments must not create ledger revenue",
  );
  await database.query(
    "insert into ambassadors (user_id, ambassador_ref, referral_code) values ($1, 'AMB-DEMO-GUARD', 'DEMO-GUARD')",
    [ambassadorId],
  );
  await assert.rejects(
    database.query(
      `insert into ambassador_commissions (commission_ref, ambassador_id, booking_id, amount_minor)
       values ('DEMO-GUARD-COMMISSION', $1, $2, 1500)`,
      [ambassadorId, bookingId],
    ),
    /Demo bookings cannot create ambassador commissions/,
    "demo bookings must not create ambassador payouts",
  );

  const demoPaymentState = await database.query(
    "select provider, status, paid_at from payments where id = $1",
    [paymentId],
  );
  assert.deepEqual(demoPaymentState.rows[0], { provider: "demo", status: "demo", paid_at: null });

  console.log("Fresh migrations, repeat application, and demo no-money safeguards passed.");
} finally {
  await database.close();
}
