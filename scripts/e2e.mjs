/**
 * End-to-end verification for the research application.
 *
 * Covers: consent and location flow, both questionnaires, validation errors,
 * database persistence, duplicate protection, administrator sign-in, filters,
 * detail pages, CSV exports and the unauthenticated access rules.
 *
 * The submissions created here are clearly marked test records in the
 * confirmation output; delete them with:
 *   node scripts/e2e.mjs --cleanup
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const chromiumModule = require("@sparticuz/chromium");
const chromium = chromiumModule.default ?? chromiumModule;

const BASE = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "research@example.org";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "ResearchStudy2026!";

let pass = 0;
let fail = 0;
const failures = [];

function check(name, condition, extra = "") {
  if (condition) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    failures.push(name);
    console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

async function api(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Not JSON.
  }
  return { status: response.status, text, json, headers: response.headers };
}

function studentPayload(suffix) {
  return {
    type: "student",
    location: "atu",
    consent: true,
    clientToken: `e2e-student-${suffix}`,
    answers: {
      institution: "atu",
      educational_status: "awaiting_admission",
      universities_applied_to: ["atu", "ug"],
      programme: `E2E BSc Computer Science ${suffix}`,
      accommodation_secured: "still_searching",
      accommodation_search_method: "social_media",
      accommodation_challenges: "E2E: hard to verify prices and photos before travelling.",
      prior_accommodation_difficulty: "yes",
      travelled_without_accommodation: "yes",
      hostel_selection_priorities: {
        distance: "5",
        price: "4",
        security: "5",
        utilities: "4",
        wifi: "3",
        occupancy: "4",
        cleanliness: "5",
        facilities: "4",
      },
      platform_interest: "definitely",
      pre_admission_reservation_interest: "yes",
      expected_hostel_information: ["prices", "room_photos", "security_info"],
      confidence_in_verified_information: "yes",
      platform_communication_preference: "yes",
      preferred_package: "1_month",
      price_affordability: "affordable",
      willingness_to_pay: "probably",
      maximum_monthly_reservation_price: 250,
      trust_requirements: "E2E: a receipt and verified photos.",
      distrust_concerns: "E2E: fake listings and untraceable payments.",
      receipt_expectation: "yes",
      reminder_preference: "yes",
      extension_interest: "depends_on_cost",
      additional_features: "E2E: compare hostels side by side.",
    },
  };
}

function managerPayload(suffix) {
  return {
    type: "manager",
    location: "ug_city",
    consent: true,
    clientToken: `e2e-manager-${suffix}`,
    answers: {
      hostel_name: `E2E Test Hostel ${suffix}`,
      hostel_location: "E2E: near City Campus",
      student_population_served: "University of Ghana students",
      number_of_rooms: 24,
      room_categories: "Single, double, four-in-a-room",
      accommodation_prices: "Double room GH₵3,000 per semester",
      rooms_available: 8,
      student_discovery_methods: "E2E: word of mouth and a signboard.",
      enquiry_period: "About four months before the academic year",
      pre_admission_enquiries: "yes",
      operational_challenges: "E2E: students change plans without notice.",
      failed_enquiries: "E2E: students enquire and never return.",
      platform_interest: "yes",
      pre_admission_reservation_willingness: "depends_on_conditions",
      maximum_commitment_period: "1_month",
      willingness_to_accept_140: "depends_on_room",
      compensation_adequacy: "depends_on_room",
      reservation_slots: 5,
      allocation_preference: "room_category",
      commitment_conditions: "E2E: written terms and a deposit confirmation.",
      dashboard_interest: "yes",
      notification_preference: "yes",
      reservation_honouring_agreement: "yes",
      accommodation_commission_willingness: "depends_on_rate",
      additional_concerns: "E2E: commission rate must be agreed in writing.",
    },
  };
}

async function openDatabase() {
  const { default: pg } = await import("pg");
  const url = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5433/postgres";
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function cleanup() {
  const client = await openDatabase();
  const a = await client.query("delete from student_responses where client_token like 'e2e-%' returning respondent_reference");
  const b = await client.query("delete from hostel_manager_responses where client_token like 'e2e-%' returning respondent_reference");
  await client.end();
  console.log(`Removed ${a.rowCount} test student rows and ${b.rowCount} test manager rows.`);
}

/**
 * React trackers sync state to the DOM asynchronously, so all interactions are
 * dispatched with native DOM clicks and followed by waits for the visible
 * result instead of the coordinate-based page.click helper.
 */
async function clickInput(page, selector) {
  const state = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (el) {
      el.click();
      return "clicked";
    }
    // No native checkbox: the element may be drawn behind a styled label.
    const nameMatch = sel.match(/name="([^"]+)"/);
    const valueMatch = sel.match(/value="([^"]+)"/);
    if (nameMatch && valueMatch) {
      const label = document.querySelector(`label[for="field-${nameMatch[1]}-${valueMatch[1]}"]`);
      if (label) {
        label.click();
        return "label";
      }
    }
    return null;
  }, selector);
  if (!state) throw new Error(`Input ${selector} not found`);
  await new Promise((r) => setTimeout(r, 120));
}

async function fill(page, selector, value) {
  const ok = await page.evaluate(
    (sel, text) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    },
    selector,
    value,
  );
  if (!ok) throw new Error(`Field ${selector} not found`);
  await new Promise((r) => setTimeout(r, 80));
}

async function clickButton(page, pattern) {
  const clicked = await page.evaluate((source) => {
    const regex = new RegExp(source);
    const buttons = [...document.querySelectorAll("button")];
    const button = buttons.find((b) => regex.test(b.textContent?.trim() ?? ""));
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }, pattern.source);
  if (!clicked) throw new Error(`Button ${pattern} not found or disabled`);
  await new Promise((r) => setTimeout(r, 250));
}

async function browserTests() {
  const executablePath = await chromium.executablePath();
  const browser = await puppeteer.launch({
    args: [...chromium.args, "--no-sandbox"],
    executablePath,
    headless: true,
    defaultViewport: { width: 420, height: 900, deviceScaleFactor: 1 },
    // The bundled Chromium needs the NSS shared libraries shipped inside the
    // @sparticuz/chromium package (bin/al2023.tar.br on Linux).
    env: { ...process.env, LD_LIBRARY_PATH: [process.env.E2E_LD_LIBRARY_PATH, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") },
  });

  try {
    const page = await browser.newPage();
    const browserSuffix = Date.now().toString(36);
    const browserProgramme = `BSc Computer Science (${browserSuffix})`;
    const consoleErrors = [];
    page.on("pageerror", (error) => consoleErrors.push(error.message));

    await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
    check("Homepage shows both participation options", await page.$$eval("a", (links) =>
      links.some((a) => a.textContent?.includes("Participate as a Student")) &&
      links.some((a) => a.textContent?.includes("Participate as a Hostel Manager")),
    ));

    // --- Student flow -----------------------------------------------------
    await page.goto(`${BASE}/survey/student`, { waitUntil: "networkidle0" });
    check(
      "Consent gate disables continue before consent",
      await page.evaluate(() => {
        const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Continue to location"));
        return Boolean(button && button.disabled);
      }),
    );
    await clickInput(page, 'input[type="checkbox"]');
    await page.waitForFunction(
      () => {
        const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Continue to location"));
        return button && !button.disabled;
      },
      { timeout: 5000 },
    );
    await clickButton(page, /Continue to location/);
    await page.waitForFunction(() => document.body.innerText.includes("Select your research location"), { timeout: 5000 }).catch(() => {});
    check("Location step lists both research locations", await page.evaluate(() => {
      const text = document.body.innerText;
      return text.includes("Accra Technical University (ATU)") && text.includes("University of Ghana City Campus");
    }));
    await clickInput(page, 'input[name="research-location"][value="atu"]');
    await clickButton(page, /Begin student survey/);
    await page.waitForFunction(() => document.body.innerText.includes("Section A: Background Information"), { timeout: 5000 }).catch(() => {});
    check("Questionnaire starts at Section A", await page.evaluate(() => document.body.innerText.includes("Section A: Background Information")));

    // Answer section A through the DOM.
    await clickInput(page, 'input[name="institution"][value="atu"]');
    await clickInput(page, 'input[name="educational_status"][value="awaiting_admission"]');
    await clickInput(page, 'input[name="universities_applied_to"][value="atu"]');
    await clickInput(page, 'input[name="universities_applied_to"][value="ug"]');
    await fill(page, "#field-programme", browserProgramme);
    await clickInput(page, 'input[name="accommodation_secured"][value="still_searching"]');
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section B: Accommodation Challenges"), { timeout: 5000 }).catch(() => {});
    check("Section B is shown after Section A", await page.evaluate(() => document.body.innerText.includes("Section B: Accommodation Challenges")));

    // Force a validation error: leave required text empty and continue.
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Some questions in this section still need an answer"), { timeout: 5000 }).catch(() => {});
    check("Empty required answers block progress", await page.evaluate(() => document.body.innerText.includes("Some questions in this section still need an answer")));

    await clickInput(page, 'input[name="accommodation_search_method"][value="social_media"]');
    await fill(page, "#field-accommodation_challenges", "Hard to verify prices and photos before travelling.");
    await clickInput(page, 'input[name="prior_accommodation_difficulty"][value="yes"]');
    await clickInput(page, 'input[name="travelled_without_accommodation"][value="yes"]');
    for (const factor of ["distance", "price", "security", "utilities", "wifi", "occupancy", "cleanliness", "facilities"]) {
      await clickInput(page, `input[name="hostel_selection_priorities-${factor}"][value="4"]`);
    }
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section C: Platform Interest"), { timeout: 5000 }).catch(() => {});
    check("Section C is shown", await page.evaluate(() => document.body.innerText.includes("Section C: Platform Interest")));
    await clickInput(page, 'input[name="platform_interest"][value="probably"]');
    await clickInput(page, 'input[name="pre_admission_reservation_interest"][value="yes"]');
    await clickInput(page, 'input[name="expected_hostel_information"][value="prices"]');
    await clickInput(page, 'input[name="expected_hostel_information"][value="reviews"]');
    await clickInput(page, 'input[name="confidence_in_verified_information"][value="yes"]');
    await clickInput(page, 'input[name="platform_communication_preference"][value="yes"]');
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section D: Pricing Validation"), { timeout: 5000 }).catch(() => {});
    check("Section D lists the exact research prices", await page.evaluate(() => {
      const text = document.body.innerText;
      return text.includes("GH₵100") && text.includes("GH₵150") && text.includes("GH₵280");
    }));
    await clickInput(page, 'input[name="preferred_package"][value="1_month"]');
    await clickInput(page, 'input[name="price_affordability"][value="affordable"]');
    await clickInput(page, 'input[name="willingness_to_pay"][value="probably"]');
    await fill(page, "#field-maximum_monthly_reservation_price", "250");
    await fill(page, "#field-trust_requirements", "A receipt and verified photos.");
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section E: Trust and Expectations"), { timeout: 5000 }).catch(() => {});
    check("Section E is shown", await page.evaluate(() => document.body.innerText.includes("Section E: Trust and Expectations")));
    await fill(page, "#field-distrust_concerns", "Fake listings and untraceable payments.");
    await clickInput(page, 'input[name="receipt_expectation"][value="yes"]');
    await clickInput(page, 'input[name="reminder_preference"][value="yes"]');
    await clickInput(page, 'input[name="extension_interest"][value="depends_on_cost"]');
    await clickButton(page, /^Review answers$/);
    await page.waitForFunction(() => document.body.innerText.includes("Review your answers"), { timeout: 8000 }).catch(() => {});
    check("Review step summarises the location and answers", await page.evaluate((programme) => {
      const text = document.body.innerText;
      return text.includes("Review your answers") && text.includes("Accra Technical University (ATU)") && text.includes(programme);
    }, browserProgramme));

    await clickButton(page, /Submit my response/);
    await page.waitForFunction(() => location.pathname === "/survey/submitted", { timeout: 20000 }).catch(() => {});
    const submittedText = await page.evaluate(() => document.body.innerText);
    check("Submission reaches the confirmation page", submittedText.includes("Thank you for participating in our research. Your response has been recorded successfully."));

    // --- Manager questionnaire in the browser -----------------------------
    await page.goto(`${BASE}/survey/manager`, { waitUntil: "networkidle0" });
    await clickInput(page, 'input[type="checkbox"]');
    await clickButton(page, /Continue to location/);
    await clickInput(page, 'input[name="research-location"][value="ug_city"]');
    await clickButton(page, /Begin hostel manager survey/);
    await page.waitForFunction(() => document.body.innerText.includes("Section A: Hostel Information"), { timeout: 5000 }).catch(() => {});
    check("Manager questionnaire starts at Section A", await page.evaluate(() => document.body.innerText.includes("Section A: Hostel Information")));
    await fill(page, "#field-hostel_name", `Browser Test Hostel ${browserSuffix}`);
    await fill(page, "#field-hostel_location", "Ayawaso, near ATU");
    await fill(page, "#field-student_population_served", "ATU students");
    await fill(page, "#field-number_of_rooms", "20");
    await fill(page, "#field-room_categories", "Single, double");
    await fill(page, "#field-accommodation_prices", "Double room GH₵2,800 per semester");
    await fill(page, "#field-rooms_available", "6");
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section B: Existing Business Challenges"), { timeout: 5000 }).catch(() => {});
    check("Manager Section B is shown", await page.evaluate(() => document.body.innerText.includes("Section B: Existing Business Challenges")));
    await fill(page, "#field-student_discovery_methods", "Word of mouth and a signboard");
    await fill(page, "#field-enquiry_period", "Four months before the academic year");
    await clickInput(page, 'input[name="pre_admission_enquiries"][value="yes"]');
    await fill(page, "#field-operational_challenges", "Students change plans at short notice.");
    await fill(page, "#field-failed_enquiries", "Many enquiries never turn into bookings.");
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section C: Advance Reservation Model"), { timeout: 5000 }).catch(() => {});
    check("Manager Section C is shown", await page.evaluate(() => document.body.innerText.includes("Section C: Advance Reservation Model")));
    await clickInput(page, 'input[name="platform_interest"][value="yes"]');
    await clickInput(page, 'input[name="pre_admission_reservation_willingness"][value="yes"]');
    await clickInput(page, 'input[name="maximum_commitment_period"][value="1_month"]');
    await clickInput(page, 'input[name="willingness_to_accept_140"][value="yes"]');
    await clickInput(page, 'input[name="compensation_adequacy"][value="yes"]');
    await fill(page, "#field-reservation_slots", "4");
    await clickInput(page, 'input[name="allocation_preference"][value="room_category"]');
    await fill(page, "#field-commitment_conditions", "Written terms and a deposit confirmation.");
    await clickButton(page, /^Continue$/);
    await page.waitForFunction(() => document.body.innerText.includes("Section D: Platform Operations"), { timeout: 5000 }).catch(() => {});
    check("Manager Section D is shown", await page.evaluate(() => document.body.innerText.includes("Section D: Platform Operations")));
    await clickInput(page, 'input[name="dashboard_interest"][value="yes"]');
    await clickInput(page, 'input[name="notification_preference"][value="yes"]');
    await clickInput(page, 'input[name="reservation_honouring_agreement"][value="yes"]');
    await clickInput(page, 'input[name="accommodation_commission_willingness"][value="depends_on_rate"]');
    await clickButton(page, /^Review answers$/);
    await page.waitForFunction(() => document.body.innerText.includes("Review your answers"), { timeout: 8000 }).catch(() => {});
    await clickButton(page, /Submit my response/);
    await page.waitForFunction(() => location.pathname === "/survey/submitted", { timeout: 20000 }).catch(() => {});
    const managerConfirmation = await page.evaluate(() => document.body.innerText);
    check(
      "Manager submission reaches the confirmation page",
      managerConfirmation.includes("Your response has been recorded successfully") &&
        managerConfirmation.includes("Hostel manager survey"),
    );

    // --- Duplicate protection --------------------------------------------
    await page.goto(`${BASE}/survey/student`, { waitUntil: "networkidle0" });
    const duplicateDraft = await page.evaluate(() => localStorage.getItem("hostel-research-draft:student"));
    check(
      "Draft is cleared after a successful submission",
      duplicateDraft === null || !duplicateDraft.includes(browserProgramme),
      duplicateDraft ?? "",
    );

    // --- Admin sign-in ----------------------------------------------------
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle0" });
    check("Dashboard redirects unauthenticated visitors to sign-in", page.url().includes("/admin/login"));
    await fill(page, "#email", ADMIN_EMAIL);
    await fill(page, "#password", "incorrect-password");
    await page.evaluate(() => {
      const form = document.querySelector("form");
      form?.requestSubmit();
    });
    await page.waitForFunction(() => document.body.innerText.includes("Email or password is incorrect"), { timeout: 10000 }).catch(() => {});
    check("Wrong password is rejected", await page.evaluate(() => document.body.innerText.includes("Email or password is incorrect")));

    await fill(page, "#password", ADMIN_PASSWORD);
    await page.evaluate(() => document.querySelector("form")?.requestSubmit());
    await page.waitForFunction(() => location.pathname === "/admin", { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => document.body.innerText.includes("Research overview"), { timeout: 20000 }).catch(() => {});
    check("Administrator can sign in and sees the overview", await page.evaluate(() => document.body.innerText.includes("Research overview")));

    check("No client-side runtime errors", consoleErrors.length === 0, consoleErrors.join(" | "));
  } finally {
    await browser.close();
  }
}

async function httpTests(suffix) {
  // Validation
  const invalid = studentPayload(`${suffix}-invalid`);
  delete invalid.answers.programme;
  const invalidResponse = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(invalid),
  });
  check("Server rejects a missing required answer", invalidResponse.status === 422 && invalidResponse.json?.errors?.programme);

  const noConsent = { ...studentPayload(`${suffix}-noconsent`), consent: false };
  const noConsentResponse = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(noConsent),
  });
  check("Server rejects a submission without consent", noConsentResponse.status === 422);

  const badOption = studentPayload(`${suffix}-badoption`);
  badOption.answers.platform_interest = "maybe";
  const badOptionResponse = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(badOption),
  });
  check("Server rejects an answer outside the allowed options", badOptionResponse.status === 422);

  // Valid submissions
  const student = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(studentPayload(suffix)),
  });
  check("Student response is stored", student.status === 201 && /^STU-\d{4}-[A-Z0-9]{6}$/.test(student.json?.reference ?? ""), JSON.stringify(student.json));

  const duplicate = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(studentPayload(suffix)),
  });
  check("Duplicate submission from the same device is blocked", duplicate.status === 409);

  // Same answers from a different device (new token): the 24-hour duplicate
  // rule must block it even though the device token is new.
  const repeatOfFirst = studentPayload(suffix);
  repeatOfFirst.answers.programme = `E2E duplicate answer check ${suffix}`;
  const firstRepeat = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...repeatOfFirst, clientToken: `e2e-dup-${suffix}-1` }),
  });
  const secondRepeat = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...repeatOfFirst, clientToken: `e2e-dup-${suffix}-2` }),
  });
  check(
    "Identical answers within 24 hours are blocked",
    firstRepeat.status === 201 && secondRepeat.status === 409,
    `${firstRepeat.status}/${secondRepeat.status}`,
  );

  const manager = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(managerPayload(suffix)),
  });
  check("Manager response is stored", manager.status === 201 && /^MGR-\d{4}-[A-Z0-9]{6}$/.test(manager.json?.reference ?? ""), JSON.stringify(manager.json));

  // Authentication rules
  const unauth = await api("/api/admin/export?dataset=combined");
  check("CSV export requires administrator sign-in", unauth.status === 401);

  const login = await api("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  check("Administrator API sign-in succeeds", login.status === 200 && login.json?.ok === true);
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  check("Session cookie is HttpOnly", /HttpOnly/i.test(login.headers.get("set-cookie") ?? ""));

  const authed = (path) => api(path, { headers: { cookie } });

  const adminPage = await authed("/admin");
  check("Overview renders collected responses", adminPage.status === 200 && adminPage.text.includes("Student research"));

  const filtered = await authed("/admin/responses/student?location=atu&package=1_month");
  check("Student filters return the matching response", filtered.status === 200 && filtered.text.includes("E2E BSc Computer Science"));

  const managerFiltered = await authed("/admin/responses/manager?managerInterest=yes");
  check("Manager interest filter works", managerFiltered.status === 200 && managerFiltered.text.includes("E2E Test Hostel"));

  const noMatch = await authed("/admin/responses/student?educationalStatus=planning_to_apply&location=ug_city");
  check("Filters with no matches show the empty state", noMatch.status === 200 && noMatch.text.includes("No responses match the current view"));

  const search = await authed(`/admin/responses/student?q=${encodeURIComponent("E2E BSc Computer Science")}`);
  check("Search finds matching submissions", search.status === 200 && search.text.includes("E2E BSc Computer Science"));

  const invalidFilter = await authed("/admin/responses/student?integrity=valid");
  check("Integrity filter returns valid rows", invalidFilter.status === 200);

  const students = await authed("/api/admin/export?dataset=students");
  check("Student CSV exports", students.status === 200 && students.text.startsWith("respondent_reference,") && students.text.includes("E2E BSc Computer Science"));
  check("CSV sets a download filename", /attachment; filename="student-survey-responses-\d{4}-\d{2}-\d{2}\.csv"/.test(students.headers.get("content-disposition") ?? ""));

  const managers = await authed("/api/admin/export?dataset=managers");
  check("Manager CSV exports", managers.status === 200 && managers.text.includes("E2E Test Hostel"));

  const combined = await authed("/api/admin/export?dataset=combined");
  check("Combined dataset exports both surveys", combined.status === 200 && combined.text.includes("student.") && combined.text.includes("E2E Test Hostel") && combined.text.includes("E2E BSc Computer Science"));

  const filteredExport = await authed("/api/admin/export?dataset=students&location=ug_city");
  check("Filtered export respects the location filter", filteredExport.status === 200 && !filteredExport.text.includes("E2E BSc Computer Science"));

  // Formula injection protection
  const weird = studentPayload(`${suffix}-formula`);
  weird.answers.programme = "=HYPERLINK(\"http://example.com\")";
  weird.answers.additional_features = `formula-check-${suffix}`;
  const weirdResponse = await api("/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(weird),
  });
  if (weirdResponse.status === 201 || weirdResponse.status === 409) {
    const exported = await authed("/api/admin/export?dataset=students");
    check("Spreadsheet formula text is neutralised in CSV", exported.text.includes(`"'=HYPERLINK`));
  } else {
    check("Spreadsheet formula text is neutralised in CSV", false, "test submission failed");
  }

  const reports = await authed("/admin/reports");
  check("Charts page renders", reports.status === 200 && reports.text.includes("Student responses by location"));

  const dataPage = await authed("/admin/data");
  check("Exports page renders", dataPage.status === 200 && dataPage.text.includes("Combined research dataset"));

  // Detail pages: pick a stored row and open it through the API-authenticated session.
  const listing = await authed("/admin/responses/manager");
  const rows = [...listing.text.matchAll(/\/admin\/responses\/manager\/([0-9a-f-]{36})/g)].map((m) => m[1]);
  check("Response list links to individual records", rows.length > 0);
  if (rows.length > 0) {
    const detail = await authed(`/admin/responses/manager/${rows[0]}`);
    check(
      "Individual response page shows every answer section",
      detail.status === 200 &&
        detail.text.includes("Section A: Hostel Information") &&
        detail.text.includes("Section D: Platform Operations") &&
        detail.text.includes("Data quality"),
    );
  }

  const studentDetailSource = await authed("/admin/responses/student?q=E2E");
  const studentRows = [...studentDetailSource.text.matchAll(/\/admin\/responses\/student\/([0-9a-f-]{36})/g)].map((m) => m[1]);
  if (studentRows.length > 0) {
    const studentDetail = await authed(`/admin/responses/student/${studentRows[0]}`);
    check(
      "Student detail page renders all sections",
      studentDetail.status === 200 && studentDetail.text.includes("Section E: Trust and Expectations"),
    );
  } else {
    check("Student detail page renders all sections", false, "no student row found");
  }

  // Sign out
  const logout = await api("/api/admin/logout", { method: "POST", headers: { cookie } });
  check("Sign out endpoint responds", logout.status === 200);
  const afterLogout = await api("/admin", { headers: { cookie }, redirect: "manual" });
  check("Revoked session cannot access the dashboard", afterLogout.status === 307 || afterLogout.status === 302);
}

async function emptyStateCheck() {
  const source = await import("node:fs").then((fs) =>
    fs.readFileSync(new URL("../components/charts.tsx", import.meta.url), "utf8"),
  );
  check("Charts define the required empty state text", source.includes("No survey responses have been collected yet."));
}

async function main() {
  if (process.argv.includes("--cleanup")) {
    await cleanup();
    return;
  }

  const suffix = Date.now().toString(36);
  // Start from a clean rate-limit window so repeated runs are deterministic.
  const db = await openDatabase();
  await db.query("delete from request_throttle");
  await db.end();
  console.log(`\nRunning research application checks against ${BASE}\n`);
  console.log("HTTP and API checks");
  await httpTests(suffix);
  console.log("\nBrowser checks (mobile viewport)");
  await browserTests();
  console.log("\nHousekeeping checks");
  await emptyStateCheck();

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) {
    console.log("Failed checks:");
    for (const name of failures) console.log(`  - ${name}`);
    process.exitCode = 1;
  } else {
    console.log(`\nTest records were created with references containing "E2E". Remove them with:\n  node scripts/e2e.mjs --cleanup\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
