/**
 * Captures screenshots of every screen at a phone width for visual review.
 * Usage: node scripts/screenshots.mjs [base-url] [output-dir]
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const chromiumModule = require("@sparticuz/chromium");
const chromium = chromiumModule.default ?? chromiumModule;

const BASE = process.argv[2] ?? process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const OUT = process.argv[3] ?? "screens";
const EMAIL = process.env.E2E_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD;

fs.mkdirSync(OUT, { recursive: true });

const click = async (page, selector) => {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`missing ${sel}`);
    el.click();
  }, selector);
  await new Promise((r) => setTimeout(r, 120));
};

const fill = async (page, selector, value) => {
  await page.evaluate(
    (sel, text) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`missing ${sel}`);
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    selector,
    value,
  );
};

const clickButton = async (page, pattern) => {
  const ok = await page.evaluate((source) => {
    const regex = new RegExp(source);
    const button = [...document.querySelectorAll("button")].find((b) => regex.test(b.textContent?.trim() ?? "") && !b.disabled);
    if (!button) return false;
    button.click();
    return true;
  }, pattern);
  if (!ok) throw new Error(`button ${pattern} not available`);
  await new Promise((r) => setTimeout(r, 350));
};

async function main() {
  const browser = await puppeteer.launch({
    args: [...chromium.args, "--no-sandbox"],
    executablePath: await chromium.executablePath(),
    headless: true,
    defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2 },
    env: { ...process.env },
  });
  const page = await browser.newPage();
  const shot = async (name) => {
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    console.log(`captured ${name}.png`);
  };

  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await shot("01-home");

  await page.goto(`${BASE}/survey/student`, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle0" });
  await shot("02-student-consent");
  await click(page, 'input[type="checkbox"]');
  await clickButton(page, "Continue to location");
  await shot("03-location");
  await click(page, 'input[name="research-location"][value="atu"]');
  await clickButton(page, "Begin student survey");
  await shot("04-student-section-a");
  await click(page, 'input[name="institution"][value="atu"]');
  await click(page, 'input[name="educational_status"][value="awaiting_admission"]');
  await click(page, 'input[name="universities_applied_to"][value="atu"]');
  await fill(page, "#field-programme", "BSc Computer Science");
  await click(page, 'input[name="accommodation_secured"][value="still_searching"]');
  await clickButton(page, "^Continue$");
  await new Promise((r) => setTimeout(r, 300));
  await shot("05-student-section-b");
  await click(page, 'input[name="accommodation_search_method"][value="social_media"]');
  await fill(page, "#field-accommodation_challenges", "Prices change between visits and photos are often out of date.");
  await click(page, 'input[name="prior_accommodation_difficulty"][value="yes"]');
  await click(page, 'input[name="travelled_without_accommodation"][value="yes"]');
  for (const f of ["distance", "price", "security", "utilities", "wifi", "occupancy", "cleanliness", "facilities"]) {
    await click(page, `input[name="hostel_selection_priorities-${f}"][value="4"]`);
  }
  await clickButton(page, "^Continue$");
  await new Promise((r) => setTimeout(r, 300));
  await click(page, 'input[name="platform_interest"][value="probably"]');
  await click(page, 'input[name="pre_admission_reservation_interest"][value="yes"]');
  await click(page, 'input[name="expected_hostel_information"][value="prices"]');
  await click(page, 'input[name="confidence_in_verified_information"][value="yes"]');
  await click(page, 'input[name="platform_communication_preference"][value="yes"]');
  await clickButton(page, "^Continue$");
  await new Promise((r) => setTimeout(r, 300));
  await shot("06-student-section-d-pricing");
  await click(page, 'input[name="preferred_package"][value="1_month"]');
  await click(page, 'input[name="price_affordability"][value="affordable"]');
  await click(page, 'input[name="willingness_to_pay"][value="probably"]');
  await fill(page, "#field-maximum_monthly_reservation_price", "250");
  await fill(page, "#field-trust_requirements", "A receipt, verified photos and a contact person.");
  await clickButton(page, "^Continue$");
  await new Promise((r) => setTimeout(r, 300));
  await fill(page, "#field-distrust_concerns", "Fake listings and payments without a receipt.");
  await click(page, 'input[name="receipt_expectation"][value="yes"]');
  await click(page, 'input[name="reminder_preference"][value="yes"]');
  await click(page, 'input[name="extension_interest"][value="depends_on_cost"]');
  await clickButton(page, "^Review answers$");
  await shot("07-student-review");

  await page.goto(`${BASE}/survey/manager`, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle0" });
  await click(page, 'input[type="checkbox"]');
  await clickButton(page, "Continue to location");
  await click(page, 'input[name="research-location"][value="ug_city"]');
  await clickButton(page, "Begin hostel manager survey");
  await shot("08-manager-section-a");

  await page.goto(`${BASE}/admin/login`, { waitUntil: "networkidle0" });
  await shot("09-admin-login");

  if (EMAIL && PASSWORD) {
    await fill(page, "#email", EMAIL);
    await fill(page, "#password", PASSWORD);
    await page.evaluate(() => document.querySelector("form")?.requestSubmit());
    await page.waitForFunction(() => location.pathname === "/admin", { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.innerText.includes("Signed in as"), { timeout: 2000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 800));
    await shot("10-admin-overview");
    await page.goto(`${BASE}/admin/responses/student`, { waitUntil: "networkidle0" });
    await shot("11-admin-student-list");
    await page.goto(`${BASE}/admin/reports`, { waitUntil: "networkidle0" });
    await new Promise((r) => setTimeout(r, 1200));
    await shot("12-admin-charts");
    await page.goto(`${BASE}/admin/data`, { waitUntil: "networkidle0" });
    await shot("13-admin-exports");
  }

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
