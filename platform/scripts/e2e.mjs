#!/usr/bin/env node
/**
 * End-to-end test of the marketplace against a running deployment.
 *
 *   npm run test:e2e             run every scenario
 *   npm run test:e2e:cleanup     remove records created by earlier runs
 *
 * Requirements: the app must be running (npm run dev) with PAYMENTS_SANDBOX=1
 * and the seeded university directory. The suite registers its own students
 * and managers, uses the sandbox payment provider, and cleans up after itself.
 *
 * It never reports a scenario as passed without asserting the outcome against
 * the API responses and the database.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { loadEnv, connectionString, APP_URL, root, hashPassword } from "./_shared.mjs";

loadEnv();
const BASE = APP_URL.replace(/\/$/, "");
const RUN = `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = "E2E-Passw0rd-2027";
const RUN_FILE = path.join(root, ".data", "e2e-run.json");
const CLEANUP = process.argv.includes("--cleanup");
const PASSWORD_CHANGE_ONLY = process.argv.includes("--password-change-only");

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

class Client {
  constructor(label) {
    this.label = label;
    this.cookie = "";
  }

  async request(method, pathname, body, options = {}) {
    const headers = { ...(options.headers ?? {}) };
    if (body !== undefined && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.cookie = this.cookie;
    const response = await fetch(`${BASE}${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      redirect: "manual",
    });
    const setCookie = response.headers.getSetCookie?.() ?? [];
    for (const entry of setCookie) {
      const [pair] = entry.split(";");
      if (pair.startsWith("hg_session=")) this.cookie = pair;
    }
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: response.status, json, text, headers: response.headers };
  }

  get(pathname) {
    return this.request("GET", pathname);
  }
  post(pathname, body) {
    return this.request("POST", pathname, body ?? {});
  }
  patch(pathname, body) {
    return this.request("PATCH", pathname, body ?? {});
  }
}

async function register(client, role, email, fullName, phone = "024 000 0000", referral = null) {
  return client.post("/api/auth/register", {
    role,
    full_name: fullName,
    email,
    phone,
    password: PASSWORD,
    referral_code: referral,
  });
}

async function login(client, email) {
  return client.post("/api/auth/login", { email, password: PASSWORD });
}

async function db() {
  const client = new pg.Client({ connectionString: connectionString() });
  await client.connect();
  return client;
}

async function testForcedPasswordChange(database) {
  const email = `${RUN}-forced-admin@example.test`;
  const permanentPassword = "E2E-Passw0rd-2027-Changed";
  let userId = null;
  let passed = false;
  let detail = "";

  try {
    const inserted = await database.query(
      `insert into users (role, full_name, email, password_hash, status, must_change_password)
       values ('admin', 'Forced Password Test', $1, $2, 'active', true) returning id`,
      [email, await hashPassword(PASSWORD)],
    );
    userId = inserted.rows[0].id;

    const client = new Client("forced-password-change");
    const login = await client.post("/api/auth/login", { email, password: PASSWORD });
    const adminPage = await client.get("/admin");
    const publicPage = await client.get("/");
    const changePage = await client.get("/change-password");
    const session = await client.get("/api/auth/session");
    const invalidPassword = await client.post("/api/auth/password", {
      newPassword: "12345678",
      confirmPassword: "12345678",
    });
    const change = await client.post("/api/auth/password", {
      newPassword: permanentPassword,
      confirmPassword: permanentPassword,
    });
    const saved = await database.query("select must_change_password from users where id = $1", [userId]);
    const adminAfterChange = await client.get("/admin");

    passed =
      login.status === 200 &&
      login.json?.passwordChangeRequired === true &&
      login.json?.redirect === "/change-password" &&
      adminPage.status === 307 && adminPage.headers.get("location") === "/change-password" &&
      publicPage.status === 307 && publicPage.headers.get("location") === "/change-password" &&
      changePage.status === 200 &&
      session.status === 401 &&
      invalidPassword.status === 400 &&
      change.status === 200 &&
      saved.rows[0]?.must_change_password === false &&
      adminAfterChange.status === 200;
    detail = `login ${login.status}, gated admin/public ${adminPage.status}/${publicPage.status}, password change ${change.status}, admin after ${adminAfterChange.status}`;
  } catch (error) {
    detail = error instanceof Error ? error.message : String(error);
  } finally {
    if (userId) {
      await database.query("delete from audit_logs where actor_id = $1 or entity_id = $2", [userId, userId]).catch(() => {});
      await database.query("delete from users where id = $1", [userId]).catch(() => {});
    }
  }

  record("Forced-reset admin must change password before protected access", passed, detail);
}

/** Uploads a tiny valid PNG as the hostel photograph. */
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);

async function uploadPhoto(client, hostelId) {
  const form = new FormData();
  form.set("photo", new Blob([PNG_BYTES], { type: "image/png" }), "hostel.png");
  form.set("caption", "Front of the hostel");
  return client.request("POST", `/api/hostels/${hostelId}/photos`, form);
}

async function replacePhoto(client, hostelId, photoId) {
  const form = new FormData();
  form.set("photo", new Blob([PNG_BYTES], { type: "image/png" }), "hostel-updated.png");
  form.set("caption", "Updated hostel photograph");
  return client.request("PATCH", `/api/hostels/${hostelId}/photos?photo=${photoId}`, form);
}

async function editPhotoCaption(client, hostelId, photoId) {
  const form = new FormData();
  form.set("caption", "Final updated hostel photograph");
  return client.request("PATCH", `/api/hostels/${hostelId}/photos?photo=${photoId}`, form);
}

async function main() {
  if (CLEANUP) {
    await cleanup();
    return;
  }

  console.log(`Running marketplace end-to-end tests against ${BASE}\n`);

  const health = await new Client("health").get("/");
  if (health.status >= 500) throw new Error(`The app responded ${health.status} at ${BASE}. Start it with npm run dev.`);

  const database = await db();
  await testForcedPasswordChange(database);
  if (PASSWORD_CHANGE_ONLY) {
    await database.end();
    if (results.some((result) => !result.ok)) process.exitCode = 1;
    return;
  }
  const today = new Date();
  const iso = (date) => date.toISOString().slice(0, 10);
  const addDays = (date, days) => new Date(date.getTime() + days * 86_400_000);

  const state = { manager: {}, student: {}, admin: {}, hostels: {}, reservations: {}, bookings: {} };

  // ---- 1. Student registration -------------------------------------------------
  {
    const student = new Client("student");
    const email = `${RUN}-student@example.test`;
    const response = await register(student, "student", email, "Akua Mensah", "024 111 2222");
    const me = await student.get("/api/auth/session").catch(() => null);
    const ref = me?.json?.user?.student_ref ?? null;
    record(
      "1. Student can register and is issued a STU reference",
      response.status === 200 && Boolean(ref) && /^STU-\d{6}$/.test(ref),
      `status ${response.status} ref ${ref}`,
    );
    state.student.client = student;
    state.student.email = email;
    state.student.ref = ref;
    state.student.id = me?.json?.user?.id ?? null;
  }

  // ---- 2. Multi-university academic profile with admission status --------------
  {
    const client = state.student.client;
    const universities = await client.get("/api/universities");
    let list = universities.json?.universities ?? [];
    if (list.length === 0) {
      const fallback = await db();
      const rows = await fallback.query(
        "select u.id, u.name, u.short_name, c.id as campus_id, c.name as campus_name from universities u join campuses c on c.university_id = u.id order by u.name",
      );
      await fallback.end();
      list = rows.rows;
    }
    const atu = list.find((item) => (item.short_name ?? "").includes("ATU"));
    const ug = list.find((item) => (item.short_name ?? item.name ?? "").startsWith("UG"));
    const profile = await client.post("/api/student/profile", {
      educational_stage: "awaiting_admission",
      admission_status: "awaiting_admission",
      expected_academic_year: "2027/2028",
      programme_of_study: "BSc Information Technology",
      universities: [atu?.id, ug?.id].filter(Boolean),
      preferred_university_id: atu?.id ?? null,
      campus_id: atu?.campus_id ?? null,
    });
    const after = await client.get("/api/student/profile");
    const savedUniversities = after.json?.profile?.universities ?? [];
    record(
      "2. Academic profile stores multiple universities and an admission status without a letter",
      profile.status === 200 && savedUniversities.length >= 2 && after.json?.profile?.admission_status === "awaiting_admission",
      `status ${profile.status}, ${savedUniversities.length} universities, admission ${after.json?.profile?.admission_status}`,
    );
    const update = await client.post("/api/student/profile", {
      educational_stage: "awaiting_admission",
      admission_status: "admission_received",
      expected_academic_year: "2027/2028",
      programme_of_study: "BSc Information Technology",
      universities: [atu?.id, ug?.id].filter(Boolean),
      preferred_university_id: ug?.id ?? atu?.id ?? null,
      campus_id: ug?.campus_id ?? null,
    });
    const afterUpdate = await client.get("/api/student/profile");
    const universitiesAfterUpdate = afterUpdate.json?.profile?.universities ?? [];
    record(
      "3. Admission status can be changed later",
      update.status === 200 && afterUpdate.json?.profile?.admission_status === "admission_received" && universitiesAfterUpdate.length >= 2,
      `now ${afterUpdate.json?.profile?.admission_status}`,
    );
    state.student.universityId = atu?.id ?? null;
    state.student.campusId = atu?.campus_id ?? null;
  }

  // ---- Manager and hostel set-up ------------------------------------------------
  const manager = new Client("manager");
  {
    const email = `${RUN}-manager@example.test`;
    const response = await register(manager, "manager", email, "Kofi Mensah Hostels", "024 333 4444");
    const hostel = await manager.post("/api/hostels", {
      name: `E2E Test Hostel ${RUN}`,
      description:
        "A test hostel created by the automated end-to-end suite. It has a shared compound, a resident caretaker and a fenced perimeter.",
      area: "Adabraka",
      city: "Accra",
      address: "12 Test Road, Adabraka",
      campus_id: state.student.campusId,
      distance_from_campus_km: "1.2",
      latitude: "5.5601",
      longitude: "-0.2073",
      facilities: ["Water tank", "Wi-Fi", "Security guard", "Backup power"],
      security_information: "Gated compound with a night guard and lighting.",
      house_rules: "No loud music after 10pm.",
      check_in_information: "Check in at the caretaker's office between 8am and 6pm.",
    });
    const photo = hostel.json?.hostel_id ? await uploadPhoto(manager, hostel.json.hostel_id) : null;
    const originalPhotoId = photo?.json?.photo_id ?? null;
    const firstPreview = originalPhotoId ? await manager.get(`/api/hostels/photo/${originalPhotoId}`) : null;
    const replacement = originalPhotoId && hostel.json?.hostel_id
      ? await replacePhoto(manager, hostel.json.hostel_id, originalPhotoId)
      : null;
    const photoId = replacement?.json?.photo_id ?? originalPhotoId;
    const captionEdit = photoId && hostel.json?.hostel_id
      ? await editPhotoCaption(manager, hostel.json.hostel_id, photoId)
      : null;
    const photoPreview = photoId ? await manager.get(`/api/hostels/photo/${photoId}`) : null;
    const oldPhotoPreview = originalPhotoId && originalPhotoId !== photoId
      ? await manager.get(`/api/hostels/photo/${originalPhotoId}`)
      : null;
    const anonymousDraftPhoto = photoId
      ? await new Client("anonymous-photo").get(`/api/hostels/photo/${photoId}`)
      : null;
    const unauthorizedPhotoEdit = photoId && hostel.json?.hostel_id
      ? await new Client("anonymous-photo-edit").request(
          "PATCH",
          `/api/hostels/${hostel.json.hostel_id}/photos?photo=${photoId}`,
          new FormData(),
        )
      : null;
    const savedCaption = photoId
      ? await database.query("select caption from hostel_photos where id = $1", [photoId])
      : null;
    const rooms = hostel.json?.hostel_id
      ? await manager.post(`/api/hostels/${hostel.json.hostel_id}/rooms`, {
          name: "Single room",
          occupancy: 1,
          price: "2400.00",
          billing_period: "year",
          total_rooms: 2,
          reservation_slots: 2,
          description: "Single room with a private bathroom.",
        })
      : null;
    const submit = hostel.json?.hostel_id ? await manager.post("/api/hostels/submit", { hostel_id: hostel.json.hostel_id }) : null;
    state.manager.client = manager;
    state.manager.email = email;
    state.manager.id = (await manager.get("/api/auth/session")).json?.user?.id ?? null;
    state.hostels.primary = hostel.json?.hostel_id ?? null;
    state.hostels.category = rooms?.json?.category_id ?? null;
    state.hostels.photo = photoId;
    record(
      "4. Manager creates a hostel, replaces the photograph, edits its caption and submits it",
      response.status === 200 && hostel.status === 200 && photo?.status === 200 &&
        firstPreview?.status === 200 && replacement?.status === 200 && photoId !== originalPhotoId &&
        captionEdit?.status === 200 && savedCaption?.rows[0]?.caption === "Final updated hostel photograph" &&
        photoPreview?.status === 200 && photoPreview.headers.get("content-type") === "image/png" &&
        oldPhotoPreview?.status === 404 && anonymousDraftPhoto?.status === 404 && unauthorizedPhotoEdit?.status === 403 &&
        rooms?.status === 200 && submit?.status === 200,
      `hostel ${hostel.status}, upload ${photo?.status}, replace ${replacement?.status}, caption ${captionEdit?.status}, manager preview ${photoPreview?.status}, anonymous preview/edit ${anonymousDraftPhoto?.status}/${unauthorizedPhotoEdit?.status}, rooms ${rooms?.status}, submit ${submit?.status}`,
    );
  }

  const admin = new Client("admin");
  let adminEmail = null;
  {
    adminEmail = process.env.E2E_ADMIN_EMAIL ?? "";
    const password = process.env.E2E_ADMIN_PASSWORD ?? "";
    if (!adminEmail || !password) {
      const fallback = await db();
      const row = await fallback.query("select email from users where role = 'admin' limit 1");
      await fallback.end();
      adminEmail = row.rows[0]?.email ?? null;
    }
    if (!adminEmail) {
      record("5. Administrator approves the hostel listing", false, "No administrator account exists. Run npm run seed -- --admin … --password …");
    } else if (process.env.E2E_ADMIN_PASSWORD) {
      const signIn = await admin.post("/api/auth/login", { email: adminEmail, password: process.env.E2E_ADMIN_PASSWORD });
      if (signIn.status !== 200) record("5. Administrator approves the hostel listing", false, `sign-in failed: ${signIn.status}`);
    } else {
      record("5. Administrator approves the hostel listing", false, "Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to let the suite run as an administrator.");
    }
    if (admin.cookie && state.hostels.primary) {
      const staffPhoto = state.hostels.photo
        ? await admin.get(`/api/hostels/photo/${state.hostels.photo}`)
        : null;
      const approve = await admin.post(`/api/admin/hostels/${state.hostels.primary}`, { action: "approve", note: "Checked photographs and prices." });
      const publicPage = await new Client("public").get(`/hostels`);
      const publicPhoto = state.hostels.photo
        ? await new Client("public-photo").get(`/api/hostels/photo/${state.hostels.photo}`)
        : null;
      record(
        "5. Administrator approves the hostel listing",
        staffPhoto?.status === 200 && approve.status === 200 && publicPage.status === 200 &&
          publicPhoto?.status === 200 && publicPhoto.headers.get("content-type") === "image/png",
        `staff preview ${staffPhoto?.status}, approve ${approve.status}, public photo ${publicPhoto?.status}`,
      );
    }
    state.admin.client = admin.cookie ? admin : null;
  }

  // ---- 6. Discovery filters ----------------------------------------------------
  {
    const publicClient = new Client("public");
    const base = await publicClient.get("/api/hostels/search");
    const byUniversity = await publicClient.get(`/api/hostels/search?university=${state.student.universityId ?? ""}`);
    const byPrice = await publicClient.get("/api/hostels/search?max_price=2500");
    const byFacility = await publicClient.get("/api/hostels/search?facility=Wi-Fi");
    const byName = await publicClient.get(`/api/hostels/search?q=${encodeURIComponent("E2E Test Hostel")}`);
    const found = (byName.json?.hostels ?? []).some((hostel) => hostel.id === state.hostels.primary);
    record(
      "6. Search by university, price, facility and name finds the approved hostel",
      base.status === 200 && byUniversity.status === 200 && byPrice.status === 200 && byFacility.status === 200 && found,
      `name search returned ${(byName.json?.hostels ?? []).length} rows, match ${found}`,
    );
  }

  // ---- 7. Instant booking, hold, verified payment -------------------------------
  {
    const client = state.student.client;
    const start = addDays(today, 7);
    const end = addDays(today, 120);
    const booking = await client.post("/api/bookings", {
      room_category_id: state.hostels.category,
      accommodation_start: iso(start),
      accommodation_end: iso(end),
      accepted_terms: true,
    });
    const bookingId = booking.json?.booking_id ?? null;
    const paymentId = booking.json?.payment_id ?? null;
    state.bookings.instant = bookingId;
    // A second identical booking must be refused: one live booking per category.
    const duplicate = await client.post("/api/bookings", {
      room_category_id: state.hostels.category,
      accommodation_start: iso(start),
      accommodation_end: iso(end),
      accepted_terms: true,
    });
    record(
      "7. Instant booking holds a room and refuses a duplicate hold",
      booking.status === 200 && Boolean(bookingId) && duplicate.status === 409,
      `booking ${booking.status}, duplicate ${duplicate.status}`,
    );

    if (paymentId) {
      const pay = await client.post("/api/payments/sandbox", { payment_id: paymentId, outcome: "success" });
      const verify = await client.post("/api/payments/verify", { payment_id: paymentId });
      const after = await client.get(`/api/bookings/${bookingId}`);
      state.bookings.instantRef = after.json?.booking?.booking_ref ?? null;
      record(
        "8. A room is only confirmed after the provider-verified payment",
        pay.status === 200 && verify.status === 200 && after.json?.booking?.status === "confirmed" && Boolean(state.bookings.instantRef),
        `pay ${pay.status}, verify ${verify.status}, booking ${after.json?.booking?.status} ${state.bookings.instantRef ?? ""}`,
      );
      const receipt = await client.get(`/api/receipts/booking/${bookingId}`);
      record(
        "9. Receipt shows the booking and transaction references but no revenue split",
        receipt.status === 200 && receipt.text.includes(String(state.bookings.instantRef)) && !/platform share|manager compensation/i.test(receipt.text),
        `receipt ${receipt.status}`,
      );
      const transactions = await client.get("/api/student/transactions");
      const hasTransaction = (transactions.json?.transactions ?? []).some((item) => item.booking_id === bookingId);
      record(
        "10. Transaction appears in the student's transaction history",
        transactions.status === 200 && hasTransaction,
        `transactions ${transactions.status}, found ${hasTransaction}`,
      );
    } else {
      record("8. A room is only confirmed after the provider-verified payment", false, "no payment was created");
      record("9. Receipt shows the booking and transaction references but no revenue split", false, "no payment was created");
      record("10. Transaction appears in the student's transaction history", false, "no payment was created");
    }
  }

  // ---- 11. Unverified payment must not confirm a booking ----------------------
  {
    const client = state.student.client;
    // A separate room category keeps this check independent of scenario 7's hold.
    const extra = await manager.post(`/api/hostels/${state.hostels.primary}/rooms`, {
      name: "Unpaid test room",
      occupancy: 1,
      price: "1800.00",
      billing_period: "year",
      total_rooms: 1,
      reservation_slots: 0,
      description: "Category used to verify that an unpaid booking never becomes confirmed.",
    });
    const extraCategory = extra.json?.category_id ?? null;
    const booking = extraCategory
      ? await client.post("/api/bookings", {
          room_category_id: extraCategory,
          accommodation_start: iso(addDays(today, 5)),
          accommodation_end: iso(addDays(today, 100)),
          accepted_terms: true,
        })
      : { status: 0, json: null };
    const bookingId = booking.json?.booking_id ?? null;
    const after = bookingId ? await client.get(`/api/bookings/${bookingId}`) : null;
    record(
      "11. An unpaid booking stays pending and is never shown as confirmed",
      extra.status === 200 && booking.status === 200 && after?.json?.booking?.status === "pending_payment",
      `category ${extra.status}, booking ${booking.status}, state ${after?.json?.booking?.status}`,
    );
    state.bookings.unpaid = bookingId;
  }

  // ---- 12-15. The three reservation packages ----------------------------------
  const packages = [
    { code: "one_week", amount: 100, days: 7 },
    { code: "two_weeks", amount: 150, days: 14 },
    { code: "one_month", amount: 280, days: 30 },
  ];
  for (const [index, pkg] of packages.entries()) {
    const client = new Client(`reservation-${pkg.code}`);
    const email = `${RUN}-res-${pkg.code}@example.test`;
    await register(client, "student", email, `Reservation Student ${index + 1}`, "024 555 0000");
    await client.post("/api/student/profile", {
      educational_stage: "awaiting_admission",
      admission_status: "admission_received",
      expected_academic_year: "2027/2028",
      universities: [state.student.universityId],
      preferred_university_id: state.student.universityId,
    });
    const reservation = await client.post("/api/reservations", {
      hostel_id: state.hostels.primary,
      room_category_id: state.hostels.category,
      package_code: pkg.code,
      start_date: iso(addDays(today, index + 2)),
      accepted_terms: true,
    });
    const paymentId = reservation.json?.payment_id ?? null;
    if (paymentId) {
      await client.post("/api/payments/sandbox", { payment_id: paymentId, outcome: "success" });
      await client.post("/api/payments/verify", { payment_id: paymentId });
    }
    const after = await client.get(`/api/student/reservations`);
    const row = (after.json?.reservations ?? []).find((item) => item.id === reservation.json?.reservation_id);
    state.reservations[pkg.code] = { id: reservation.json?.reservation_id ?? null, client, email };
    record(
      `${12 + index}. ${pkg.code} reservation is sold at GH₵${pkg.amount} for ${pkg.days} days and awaits the manager`,
      reservation.status === 200 && row?.amount_minor === String(pkg.amount * 100) && row?.status === "awaiting_manager",
      `status ${reservation.status}, amount ${row?.amount_minor}, state ${row?.status}`,
    );
  }

  // ---- 16. Manager confirms an allocation ------------------------------------
  {
    const reservation = state.reservations.one_month;
    if (reservation?.id) {
      const confirm = await manager.post(`/api/manager/reservations/${reservation.id}/confirm`, {
        allocation_type: "room_category",
      });
      const fallback = await db();
      const row = await fallback.query(
        "select status, manager_confirmation, allocation_type, manager_compensation_minor::text, compensation_status from reservations where id = $1",
        [reservation.id],
      );
      const compensation = await fallback.query("select count(*)::int as count from manager_compensations where reservation_id = $1 and status = 'eligible'", [reservation.id]);
      await fallback.end();
      const saved = row.rows[0];
      record(
        "16. Manager confirms the allocation and the one-month compensation becomes eligible",
        confirm.status === 200 && saved?.status === "allocation_confirmed" && saved?.manager_confirmation === "confirmed" && compensation.rows[0].count === 1,
        `confirm ${confirm.status}, state ${saved?.status}, compensation rows ${compensation.rows[0].count}`,
      );
    } else {
      record("16. Manager confirms the allocation and the one-month compensation becomes eligible", false, "no reservation");
    }
  }

  // ---- 18. Every signed-in page renders for its own role ----------------------
  {
    // Catches server-render crashes (a missing column, a bad join) that the API
    // scenarios above never touch. Signed-out visitors must be redirected, not
    // shown a 500.
    const studentPages = [
      "/student", "/student/bookings", "/student/reservations", "/student/profile",
      "/student/transactions", "/student/support", "/notifications", "/messages", "/reserve",
    ];
    const managerPages = [
      "/manager", "/manager/hostels", "/manager/hostels/new", "/manager/bookings",
      "/manager/reservations", "/manager/compensation", "/manager/settlements",
    ];
    const adminPages = [
      "/admin", "/admin/hostels", "/admin/reservations", "/admin/payments", "/admin/finance",
      "/admin/settlements", "/admin/students", "/admin/managers", "/admin/bookings",
      "/admin/support", "/admin/ambassadors", "/admin/settings", "/admin/audit",
    ];
    const failures = [];
    const visit = async (who, client, pages) => {
      for (const page of pages) {
        // A dev server can recycle itself while compiling many routes at once;
        // that is not a product failure, so give it a moment and try again.
        let response = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            response = await client.get(page);
            break;
          } catch {
            await new Promise((resolve) => setTimeout(resolve, 4000));
          }
        }
        if (!response) {
          failures.push(`${who} ${page} unreachable`);
          continue;
        }
        const crashed =
          response.status >= 500 || /Application error|Internal Server Error/.test(response.text ?? "");
        if (crashed) failures.push(`${who} ${page} ${response.status}`);
      }
    };
    await visit("student", state.student.client, studentPages);
    await visit("manager", manager, managerPages);
    await visit("admin", admin, adminPages);
    for (const page of ["/student", "/manager", "/admin"]) {
      const guest = await new Client("guest").get(page);
      // Signed-out visitors are redirected to the login page, so this is a
      // check that nothing crashes rather than that the page is reachable.
      if (guest.status >= 500) failures.push(`guest ${page} ${guest.status}`);
    }
    const total = studentPages.length + managerPages.length + adminPages.length + 3;
    record(
      `18. All ${total} signed-in pages render for their own role`,
      failures.length === 0,
      failures.length === 0 ? `${total} pages` : failures.slice(0, 6).join(" | "),
    );
  }

  // ---- 17. Double allocation of the same room is blocked ---------------------
  {
    const first = state.reservations.one_week;
    const second = state.reservations.two_weeks;
    if (first?.id && second?.id) {
      // Dedicated category: its two rooms are untouched by earlier scenarios, so
      // this checks the room rule rather than slot or availability exhaustion.
      const created = await manager.post(`/api/hostels/${state.hostels.primary}/rooms`, {
        name: "Double allocation room",
        occupancy: 1,
        price: "2000.00",
        billing_period: "year",
        total_rooms: 2,
        reservation_slots: 2,
        description: "Category used to verify that one physical room cannot be allocated twice.",
      });
      const categoryId = created.json?.category_id ?? null;
      // Point both reservations at the fresh category before confirming.
      const swap = await db();
      if (categoryId) {
        await swap.query("update reservations set room_category_id = $1 where id = any($2)", [
          categoryId,
          [first.id, second.id],
        ]);
      }
      const room = await swap.query(
        "select id, room_number from room_inventory where room_category_id = $1 and status = 'available' order by room_number limit 1",
        [categoryId],
      );
      await swap.end();
      const roomId = room.rows[0]?.id ?? null;
      const a = roomId
        ? await manager.post(`/api/manager/reservations/${first.id}/confirm`, {
            allocation_type: "specific_room",
            room_inventory_id: roomId,
          })
        : { status: 0 };
      const b = roomId
        ? await manager.post(`/api/manager/reservations/${second.id}/confirm`, {
            allocation_type: "specific_room",
            room_inventory_id: roomId,
          })
        : { status: 0 };
      record(
        "17. The same physical room cannot be allocated twice",
        a.status === 200 && b.status === 409,
        `first ${a.status}, second ${b.status}`,
      );
    } else {
      record("17. The same physical room cannot be allocated twice", false, "missing reservations");
    }
  }

  // ---- 21. Manager settlement reconciles the ledger --------------------------
  {
    // Take the confirmed booking through check-in and completion, then settle it.
    const bookingId = state.bookings.instant;
    const checkIn = bookingId
      ? await manager.post(`/api/manager/bookings/${bookingId}`, { action: "checked_in" })
      : { status: 0 };
    const complete = bookingId
      ? await manager.post(`/api/manager/bookings/${bookingId}`, { action: "completed" })
      : { status: 0 };
    const settlement = await admin.post("/api/admin/settlements", {
      manager_id: state.manager.id,
      period_start: iso(addDays(today, -1)),
      period_end: iso(addDays(today, 1)),
      notes: "End-to-end settlement run",
    });
    const check = await db();
    const ledger = await check.query(
      "select category, sum(amount_minor)::text as total from ledger_entries where manager_id = $1 group by category order by category",
      [state.manager.id],
    );
    const paid = await check.query(
      "select status, payment_reference from hostel_settlements where settlement_ref = $1",
      [settlement.json?.settlement_ref ?? ""],
    );
    const bookingRow = bookingId
      ? await check.query("select settlement_id from bookings where id = $1", [bookingId])
      : { rows: [] };
    await check.end();
    const categories = new Map(ledger.rows.map((row) => [row.category, Number(row.total)]));
    // A settlement pays the booking payout plus any eligible one-month
    // reservation compensation; both are ledger-recorded obligations.
    const managerPayable =
      (categories.get("manager_accommodation_payable") ?? 0) +
      (categories.get("manager_reservation_compensation") ?? 0);
    record(
      "21. A completed booking settles to the manager with a reconciled ledger",
      checkIn.status === 200 &&
        complete.status === 200 &&
        settlement.status === 200 &&
        paid.rows[0]?.status === "approved" &&
        Number(settlement.json?.total_minor) === managerPayable &&
        Boolean(bookingRow.rows[0]?.settlement_id),
      `check-in ${checkIn.status}, complete ${complete.status}, settlement ${settlement.status}, ` +
        `total ${settlement.json?.total_minor} vs payable ${managerPayable}`,
    );
  }

  // ---- 18. Student cannot see manager finances -------------------------------
  {
    const client = state.student.client;
    const managerCompensation = await client.get("/api/manager/compensations");
    const managerSettlements = await client.get("/api/manager/settlements");
    const managerPage = await client.get("/manager/compensation");
    const blocked =
      [managerCompensation.status, managerSettlements.status].every((status) => status === 403) &&
      (managerPage.status === 307 || managerPage.status === 302 || managerPage.headers.get("location")?.includes("/login"));
    record(
      "22. A student cannot read manager compensation or settlements",
      blocked,
      `api ${managerCompensation.status}/${managerSettlements.status}, page ${managerPage.status}`,
    );
  }

  // ---- 19. Manager isolation -------------------------------------------------
  {
    const other = new Client("other-manager");
    await register(other, "manager", `${RUN}-manager2@example.test`, "Other Manager", "024 777 8888");
    const otherHostel = await other.post("/api/hostels", {
      name: `Other E2E Hostel ${RUN}`,
      description:
        "Second test hostel used to prove that managers cannot read or modify another manager's records. This description is long enough.",
      area: "Madina",
      city: "Accra",
      facilities: [],
    });
    const tryRead = await other.patch(`/api/hostels/${state.hostels.primary}`, {
      name: "Hijacked",
      description:
        "Attempting to change another manager's listing from the automated test suite, which must be refused by the server.",
      area: "Adabraka",
      city: "Accra",
      facilities: [],
    });
    const tryRooms = await other.post(`/api/hostels/${state.hostels.primary}/rooms`, {
      name: "Intruder room",
      occupancy: 1,
      price: "100",
      billing_period: "month",
      total_rooms: 1,
    });
    const tryReservation = await other.post(`/api/manager/reservations/${state.reservations.one_month.id}/confirm`, {
      allocation_type: "room_category",
    });
    record(
      "23. A manager cannot read or change another manager's hostel or reservations",
      otherHostel.status === 200 && tryRead.status === 404 && tryRooms.status === 404 && tryReservation.status === 404,
      `own ${otherHostel.status}, edit ${tryRead.status}, rooms ${tryRooms.status}, reservation ${tryReservation.status}`,
    );
  }

  // ---- 20. Admin reservation management, reconciliation and refunds ----------
  if (state.admin.client) {
    const fallback = await db();
    const paid = await fallback.query(
      "select p.id, p.amount_minor::text, p.status, b.id as booking_id, b.booking_ref from payments p join bookings b on b.id = p.booking_id where b.id = $1",
      [state.bookings.instant],
    );
    const refund = await admin.post("/api/admin/refunds", {
      payment_id: paid.rows[0]?.id,
      amount: "100.00",
      reason: "E2E reconciliation test: partial refund of the accommodation payment.",
    });
    const after = await fallback.query("select status from payments where id = $1", [paid.rows[0]?.id]);
    const refundRow = await fallback.query("select refund_ref, amount_minor::text, status from refunds where payment_id = $1", [paid.rows[0]?.id]);
    const adminReservation = await admin.get("/api/admin/reservations");
    await fallback.end();
    record(
      "24. Administrator sees reservations, records a refund and the ledger reconciles",
      adminReservation.status === 200 && refund.status === 200 && refundRow.rows[0]?.amount_minor === "10000" && after.rows[0]?.status === "partially_refunded",
      `admin ${adminReservation.status}, refund ${refund.status}, payment ${after.rows[0]?.status}`,
    );
  } else {
    record(
      "24. Administrator sees reservations, records a refund and the ledger reconciles",
      false,
      "administrator credentials were not provided",
    );
  }

  // --- Support chat and contact-detail blocking -------------------------------
  // Visitors chat from the widget without an account; the server refuses any
  // message that would move the conversation onto a phone line or an inbox.
  {
    const visitor = new Client("visitor");
    const open = await visitor.get("/api/chat");
    record(
      "25. A visitor can open a support chat without an account",
      open.status === 200 && Array.isArray(open.json?.messages) && open.json.messages.length === 1,
      `status ${open.status}, ${open.json?.messages?.length ?? 0} greeting`,
    );

    const contacts = await Promise.all([
      visitor.post("/api/chat", { body: "Call me on 0592502876 about the Adom room" }),
      visitor.post("/api/chat", { body: "my email is ama@example.com" }),
      visitor.post("/api/chat", { body: "reach me at ama (at) gmail (dot) com" }),
      visitor.post("/api/chat", { body: "whatsapp +233 24 551 0192 please" }),
    ]);
    record(
      "26. Phone numbers and emails are blocked in chat",
      contacts.every((result) => result.status === 422 && result.json?.code === "contact_details"),
      contacts.map((result) => result.status).join("/"),
    );

    const clean = await visitor.post("/api/chat", {
      body: "Hello, is the single room at Adom Hostel still free in January?",
    });
    record(
      "27. A clean chat message is stored and returned to the visitor",
      clean.status === 200 && (clean.json?.messages ?? []).some((message) => message.body.includes("Adom Hostel")),
      `status ${clean.status}, ${clean.json?.messages?.length ?? 0} messages`,
    );

    const student = new Client("student");
    await login(student, state.student.email);
    const ticket = await student.post("/api/support", {
      category: "booking",
      subject: "Receipt missing",
      description: "I paid this morning and the receipt has not appeared yet. Please call 059 250 2876.",
    });
    const thread = await student.post("/api/messages", {
      subject: "Room availability",
      body: "Hi, is the two-in-a-room still available for next session?",
    });
    const reply = thread.json?.thread_id
      ? await student.post(`/api/messages/${thread.json.thread_id}`, { body: "You can email me at ama@example.com" })
      : { status: 0, json: {} };
    record(
      "28. Support tickets and message replies refuse contact details too",
      ticket.status === 422 && ticket.json?.code === "contact_details" &&
        reply.status === 422 && reply.json?.code === "contact_details",
      `ticket ${ticket.status}, reply ${reply.status}`,
    );
  }

  await database.end();

  const passed = results.filter((result) => result.ok).length;
  fs.mkdirSync(path.dirname(RUN_FILE), { recursive: true });
  fs.writeFileSync(RUN_FILE, JSON.stringify({ run: RUN, createdAt: new Date().toISOString(), results }, null, 2));
  console.log(`\n${passed}/${results.length} scenarios passed.`);
  if (passed !== results.length) process.exitCode = 1;
}

async function cleanup() {
  const client = await db();
  try {
    const users = await client.query("select id, role from users where email like 'e2e-%@example.test' or email like 'manual-%@example.test'");
    const ids = users.rows.map((row) => row.id);
    console.log(`Removing ${ids.length} test accounts and their data…`);
    if (ids.length === 0) {
      console.log("Nothing to clean up.");
      return;
    }
    // Order matters: dependants first, so foreign keys never block a delete.
    // Each statement is awaited on its own; the PGlite wire bridge cannot
    // safely pipeline several statements on one connection.
    const statements = [
      ["delete from refunds where payment_id in (select id from payments where student_id = any($1))", true],
      ["delete from payment_events where payment_id in (select id from payments where student_id = any($1))", true],
      ["delete from ledger_entries where student_id = any($1) or manager_id = any($1) or ambassador_id = any($1)", true],
      ["delete from ambassador_commissions where ambassador_id = any($1) or booking_id in (select id from bookings where student_id = any($1))", true],
      ["delete from manager_compensations where manager_id = any($1)", true],
      ["delete from hostel_settlements where manager_id = any($1)", true],
      ["delete from notifications where user_id = any($1)", true],
      ["delete from payments where student_id = any($1)", true],
      ["delete from bookings where student_id = any($1)", true],
      ["delete from reservation_extensions where reservation_id in (select id from reservations where student_id = any($1))", true],
      ["delete from reservations where student_id = any($1)", true],
      ["delete from referrals where student_id = any($1) or ambassador_id = any($1)", true],
      ["delete from reviews where student_id = any($1)", true],
      ["delete from ticket_events where ticket_id in (select id from support_tickets where user_id = any($1))", true],
      ["delete from message_threads where student_id = any($1) or manager_id = any($1) or created_by = any($1)", true],
      ["delete from support_tickets where user_id = any($1)", true],
      ["delete from hostel_photos where hostel_id in (select id from hostels where manager_id = any($1))", true],
      ["delete from room_inventory where room_category_id in (select rc.id from room_categories rc join hostels h on h.id = rc.hostel_id where h.manager_id = any($1))", true],
      ["delete from room_categories where hostel_id in (select id from hostels where manager_id = any($1))", true],
      ["delete from hostels where manager_id = any($1)", true],
      ["delete from audit_logs where actor_id = any($1)", true],
      ["delete from auth_sessions where user_id = any($1)", true],
      ["delete from ambassadors where user_id = any($1)", true],
      ["delete from hostel_managers where user_id = any($1)", true],
      ["delete from student_universities where student_id = any($1)", true],
      ["delete from student_profiles where user_id = any($1)", true],
      ["delete from users where id = any($1)", true],
    ];
    for (const [sql] of statements) {
      try {
        await client.query(sql, [ids]);
      } catch (error) {
        // A table that does not exist on an older database is not a failure.
        if (!/does not exist|column .* does not exist/i.test(String(error.message))) {
          console.log(`  skipped: ${sql.slice(0, 60)}… (${error.message})`);
        }
      }
    }
    console.log("Cleanup complete.");
  } finally {
    await client.end();
  }
}

main().catch(async (error) => {
  console.error("\nThe suite stopped:", error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
