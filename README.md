# Student Hostel Reservation Study

A working market research system for validating a proposed student hostel discovery and advance reservation
platform in Accra, Ghana. It collects two separate questionnaires (50 students, 10 hostel managers), stores every
response in PostgreSQL, and gives the research team a secure dashboard with filters, charts and CSV exports.

This is a research data collection tool. It does not sell anything, take payments, contain sample respondents or
show invented statistics. Every number in the dashboard and every point in the charts comes from a submitted
questionnaire, and the charts show "No survey responses have been collected yet." until real data exists.

---

## What is included

**Respondent experience**

- Research information and informed consent before any question is shown.
- Explicit research location selection (ATU or UG City Campus); no GPS is used.
- Two independent questionnaires: student (25 questions) and hostel manager (25 questions).
- Progress indicator, per-section completion, inline validation, review-before-submit, confirmation page with a
  response reference.
- Draft saving on the device so a reload does not lose answers, and a "withdraw" action before submission.
- Anonymous: no names, phone numbers or email addresses are collected.

**Administrator dashboard** (`/admin`, sign-in required)

- Overview metrics for both surveys, data-quality flags, progress against the planned sample.
- Student metrics: total, ATU / City Campus, awaiting admission, interest, willingness to pay, most preferred
  package, average maximum price.
- Manager metrics: total, interest, one-month holders, GH₵140 acceptance, average reservation slots, concerns.
- Filter by location, educational status, reservation package, willingness to pay, manager interest, data quality.
- Full-text search, individual response pages, pagination.
- CSV export: students, hostel managers, combined dataset; exports respect the filters currently applied.
- Access log of sign-ins and exports.

**Charts** (`/admin/reports`)

1. Student responses by location
2. Educational status distribution
3. Student interest in the platform
4. Reservation package preferences
5. Price affordability distribution
6. Hostel manager participation interest
7. Manager willingness to accept GH₵140
8. Maximum reservation duration managers would offer (plus a stacked view of hostel selection factors)

---

## Running locally

```bash
npm install
npm run admin:create -- --email you@example.org --password "a long password"
npm run dev
```

Open http://localhost:3000 for the surveys and http://localhost:3000/admin/login for the dashboard.

With no `DATABASE_URL`, `npm run dev` starts a local PostgreSQL-compatible database (PGlite, PostgreSQL compiled
to WebAssembly) and the app connects to it over the normal PostgreSQL protocol. The schema in
`supabase/migrations/0001_init.sql` is applied automatically on first start. Data lives in `.data/pglite`
(git-ignored).

Test both paths and the dashboard end to end:

```bash
node scripts/e2e.mjs            # 43 checks: forms, API validation, duplicates, auth, filters, CSV
node scripts/e2e.mjs --cleanup  # remove the test rows it created
```

On Linux the bundled headless browser needs its NSS libraries:
`LD_LIBRARY_PATH=<unpacked @sparticuz/chromium bin/al2023.tar.br lib> node scripts/e2e.mjs`.

---

## Production deployment (Vercel + Supabase)

1. **Create a Postgres database** (Supabase, Neon, RDS, ...). In the Supabase SQL editor, run
   `supabase/migrations/0001_init.sql`. It creates the three required tables plus sessions, audit log and
   rate-limit tables, with constraints and indexes. If you prefer, the application also applies it on first
   request with an advisory lock; running it manually is faster and avoids cold-start races.
   RLS is enabled on every table with **no policies**, so the anon/authenticated keys cannot read research data.
2. **Create the first administrator** with `DATABASE_URL` pointing at the database:
   ```bash
   DATABASE_URL="postgresql://..." npm run admin:create -- --email you@example.org --password "a long password"
   ```
3. **Deploy to Vercel** with the environment variables below, then open `/admin/login`.

A project is already connected (`student-hostel-research`, branch `arena/d727f3e8-soft`) and builds
successfully there. Two limits apply until you finish the steps above:

- Vercel **Deployment Protection** intercepts visitors to the generated `*.vercel.app` URLs. Keep it for a
  private staging link, or turn it off in *Project → Settings → Deployment Protection* once the study is ready
  for real respondents.
- Vercel exposes the branch URL for a preview deployment only. To serve the study at the project's main
  address, merge this branch into `main` (the project's production branch) or promote the build to production.

Without `DATABASE_URL`, the deployment is safe to visit: the home page shows a "Setup required" notice and both
survey links lead to `/setup`, so no respondent can fill in a form that cannot be saved.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (required in production). Use the session pooler URL for Supabase. |
| `ADMIN_ALLOWED_EMAILS` | Optional comma-separated allow-list of administrator emails. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional bootstrap account, used only when the `admin_users` table is empty. |
| `THROTTLE_SALT` | Optional salt for hashed IPs in submission throttling. |

Security notes: passwords are hashed with scrypt (never plaintext); sessions are random 256-bit tokens stored
only as SHA-256 hashes in HttpOnly, SameSite=Lax cookies with a 12-hour lifetime; failed sign-ins are throttled
per email and IP; responses are only readable server-side and never exposed publicly; CSV cells are protected
against spreadsheet formula injection; the app sets `noindex` and restricts framing.

---

## Architecture and deviations from the preferred stack

- **Frontend**: Next.js 15 (App Router) + TypeScript + Tailwind CSS 4, mobile-first. Matches the brief.
- **Charts**: Recharts. Matches the brief.
- **Database**: PostgreSQL, with the exact `student_responses` and `hostel_manager_responses` schema from the
  brief. Two deviations, both explained in the brief's own terms:
  - **`admin_users`**: the brief asks for Supabase Auth. Supabase's hosted auth service requires a Supabase
    project provisioned outside this repository; the API is not reachable from this build environment, and the
    app must also run against a plain PostgreSQL database. Authentication is therefore implemented in the same
    `admin_users` table with scrypt password hashes, server-side sessions, throttling and an audit log. The table
    columns (`id`, `email`, `role`, `created_at`) are exactly as specified, with two additions (`password_hash`,
    `is_active`). Moving to Supabase Auth later only means replacing `lib/auth.ts`; the response tables and
    dashboard are unaffected.
  - **Local development database**: PGlite over the PostgreSQL wire protocol, so the identical SQL and driver run
    locally and in production. Production uses any managed PostgreSQL.
- **Hosting**: Vercel-ready (`npm run build`). Note that a local PGlite directory does not work on serverless
  hosting; set `DATABASE_URL` there.

---

## Privacy

No names, phone numbers or email addresses are collected. Respondents see the research purpose and give
consent before starting, can stop at any time before submitting, and are told that submitted responses cannot
be linked back to them. Administrator access is restricted and logged. Data handling follows the Ghana Data
Protection Act, 2012 (Act 843).

## Repository map

```
app/                     pages: home, surveys, confirmation, admin dashboard, API routes
components/              form fields, charts, filters, tables, navigation
lib/study.ts             questionnaire definitions (single source of truth)
lib/validation.ts        shared client/server validation and data-quality rules
lib/db.ts                PostgreSQL / PGlite connection and migrations
lib/auth.ts              administrator sessions, scrypt verification, audit log
lib/responses.ts         research queries, filters, metrics
lib/csv.ts               CSV export with formula-injection protection
supabase/migrations/     the database schema
scripts/                 create-admin, e2e tests, screenshots, local database server
```
