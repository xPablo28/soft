# Hostel Ghana — student accommodation marketplace

A website where Ghanaian students find hostels near their university and book a room. Hostel managers
list and manage their rooms; administrators verify listings and run the money.

The public site presents one path: a hostel page shows its rooms and a single "Book a room" action.
Holding a room early, while an admission decision is pending, is documented on `/reserve` and arranged
through support rather than offered as a second checkout alongside booking.

## What the product does

- **Discovery** — search by university, price, facility or name; each listing shows photos, room
  categories, house rules, security information and distance from campus.
- **Instant booking** — a room is held for 20 minutes while the student pays. The booking is confirmed
  only after the payment provider is asked, server to server, whether the money actually arrived.
- **Advance reservation** — three packages (one week GH₵100, two weeks GH₵150, one month GH₵280),
  arranged through support and served by `POST /api/reservations`. The student pays first; the manager
  then confirms the allocation. The one-month package makes the manager eligible for GH₵140
  compensation, payable in the next settlement. It is never presented to visitors as a mode of booking.
- **Money** — every movement is an immutable `ledger_entries` row. The platform commission, the amount
  payable to the manager and the manager compensation are recorded separately and never shown to
  students.
- **Roles** — student, hostel manager, administrator, support agent and ambassador, each with its own
  dashboard and its own API surface.

All amounts are stored as **minor units** (pesewas) in `bigint` columns. References follow
`STU-`/`BK-`/`RSV-`/`TXN-`/`TKT-`/`REF-`/`SET-` sequences.

## Design system — ink and ember

Three families, nothing else:

| Role | Token | Value |
| --- | --- | --- |
| Jet — type, header, footer, hero | `ink-950` … `ink-400` | `#070708` … `#9b9ba2` |
| Bone — paper, surfaces | `paper`, `paper-deep`, `surface` | `#f7f5f0`, `#eeebe4`, `#fffefc` |
| Flame — the single accent | `flame-50` … `flame-800` | `#e85000` is the working tone |

Two rules make the blend work, and both were learned the hard way:

- **The neutrals carry no red.** With a saturated orange in the room, any
  warmth in the greys turns the page to mud. Jet is `#070708` — black with a
  trace of blue — and the paper is a warm bone, not cream.
- **Flame has three jobs only:** state, live figures, and the hover/focus mark.
  Buttons are jet. When the accent appears it means something.

Screens never hard-code a hex.

The layout borrows the grammar of an editorial portfolio: a hairline rule and a
small-caps `eyebrow` over each section, a numbered index (`01`, `02`, …) that
anchors each row, and an `arrow-link` that marks anything clickable. Headings
use `--font-display` (a serif) for statements; UI stays in the sans face.

Rules that keep it from becoming decoration:

- **The accent marks state, it does not shout.** Primary buttons are jet black
  (`ui.btn`); flame is reserved for emphasis, live figures, focus and hover.
- **A layout class never owns colour.** `.display`, `.numeral` and friends set
  type only, so a dark section can set `text-paper` and win.
- **Square corners and hairlines.** Surfaces are outlined, not floating; radii
  are zero apart from a few pills.
- **No empty slots.** Where a live embed can fail (the OpenStreetMap campus
  maps), `components/CampusLocator.tsx` sits underneath with the coordinates and
  a link out, so the space always carries information.

## The opening act and scroll choreography

`components/Overture.tsx` is the first thing a new visitor sees: a drawn phone,
a hand reaching for it, and — on the tap — a wireframe building that rises out
of the screen while its windows light in flame. It plays once per browser,
skips on Escape or the Skip control, and is not rendered at all under
`prefers-reduced-motion` (the page simply opens normally). The booking tour
waits for a later visit so the two never stack.

Below it, `components/Motion.tsx` drives four scroll effects through one rAF
loop, writing CSS custom properties that the browser composites:

| Attribute | Effect |
| --- | --- |
| `[data-parallax]` | the hero's photo plane drifts against the page |
| `[data-drift]` | a layer moves at its own speed (`--drift-rate`) |
| `[data-wash]` | a section darkens as it scrolls through |
| `[data-story]` | a tall section pins one stage and turns three steps |

The pinned story is plain CSS `position: sticky` plus a scroll-progress
variable; no library, no scroll hijacking, and the page still scrolls natively.

## Motion and depth

The interface is deliberately flat, so depth comes from movement rather than
ornament. `components/Motion.tsx` is the only controller: it reveals sections as
they scroll in, leans hostel cards towards the pointer, and keeps a single rAF
loop for all of it. `components/HeroScene.tsx` puts three real listing
photographs on one perspective plane with live counts floating beside them.

Two rules keep this safe:

- **Nothing depends on JavaScript.** Hiding a section requires the `js-reveal`
  class, which only the client controller adds, and `prefers-reduced-motion`
  neutralises every transform and animation. A failed script load or a visitor
  who opts out sees the complete, static page.
- **Tilt is pointer-only.** It is gated on `(hover: hover) and (pointer: fine)`,
  so touch screens never get a card stuck mid-rotation.

"How booking a room works" is a walkthrough, not a section of the page.
`components/SiteTour.tsx` is a native `<dialog>`, so focus trapping, Escape and
the backdrop are the browser's job. It opens once per browser on a first visit,
remembers that it was seen in `localStorage`, and stays reachable from the strip
under the hero. With JavaScript off, a short summary is shown in its place.

## Support line and live chat

The support line is **059 250 2876** (`+233 592 502 876` from outside Ghana). It
is product configuration, not a database setting, and it lives in one place:
`lib/support-line.ts`. `tel:` links in the header, footer, support centre and
chat widget all dial it directly.

Visitors can talk to the team without an account. `components/SupportChat.tsx`
is a floating panel on every public page: the browser gets an httpOnly
`hg_chat` cookie, messages are stored in `chat_sessions` / `chat_messages`, and
the widget polls every five seconds so staff replies appear in place. When the
desk is closed, the panel leads with the support line instead.

Staff answer from `/admin/chat`, which lists every conversation with unread
counts and a reply box.

### Contact details are refused, not hidden

`lib/contact-guard.ts` screens text before it is stored, in both directions —
visitor to staff and staff to visitor. Phone numbers (spaced, dashed, dotted,
`+233`/`+234` form, or written out as words), email addresses, `(at)/(dot)`
obfuscation and chat handles are all rejected with a 422 `contact_details`
error, and the composer keeps the text so nothing is lost.

The guard is deliberately narrow about digit runs: platform references such as
`BK-2026-000033` and `RSV-2026-000012` are stripped first, and bare digits only
count as a phone number when they match a dialable prefix. Prices, dates, room
counts and percentages pass.

It runs in the API routes — chat, support tickets, message threads, reviews and
staff case replies — so no client can bypass it.

## Running it locally

```bash
npm install
cp .env.example .env.local     # then set PAYMENTS_SANDBOX=1 for the test provider
npm run dev                    # PGlite on 5434 + Next.js on http://localhost:3001
npm run seed -- --admin you@example.org --password "a long password"
```

`npm run dev` starts both processes: a PGlite database served over the PostgreSQL wire protocol
(`scripts/pglite-server.mjs`) and the application. No Postgres binaries are needed, and the same SQL and
driver run in production. The ordered SQL files in `supabase/migrations/` are applied automatically on
first start; `npm run schema` applies unapplied migrations to an already-running database without restarting.

### Demo accounts

These fixed-password accounts are for local development only. They are not the Production showcase credentials; newly created Production showcase managers receive random one-time passwords and must set a private password at first sign-in.

| Role | Email | Password | Lands on |
| --- | --- | --- | --- |
| Student | `student@hostelghana.test` | `Student-Passw0rd-2027` | `/student` |
| Administrator | `admin@hostelghana.test` | `Admin-Passw0rd-2027` | `/admin` |
| Operations (admin) | `ops@hostelghana.test` | `Ops-Passw0rd-2027` | `/admin` |
| Manager | `manager@hostelghana.test` | `Manager-Passw0rd-2027` | `/manager` |
| Support | `support@hostelghana.test` | `Support-Passw0rd-2027` | `/support` |
| Ambassador | `ama@hostelghana.test` | `Ama-Passw0rd-2027` | `/ambassador` |
| Manager | `kwame@hostelghana.test` | `Manager-Passw0rd-2027` | `/manager` (Adom, Legon View, Tesano) |
| Manager | `abena@hostelghana.test` | `Manager-Passw0rd-2027` | `/manager` (Kumasi Central, Madina Transit) |

The ordinary `npm run seed` command only creates the university and campus directory. To add five approved showcase listings with bundled JPEGs to a **local** database, run `npm run seed:showcase` after `npm run seed`. The fixture data is shared with the production-safe command, but the local seeder still refuses every non-loopback database; do not remove or bypass that guard.

Production has a separate, explicitly gated command. Do not run it until you have independently verified which Neon project, branch and endpoint Vercel Production's `DATABASE_URL` uses. It checks the exact endpoint hostname, requires `--allow-production`, verifies the new schema is deployed, and aborts rather than overwriting any slug that is not already marked as a demo:

```bash
npm run seed:showcase:production -- --allow-production \
  --expected-neon-host <verified-endpoint-hostname> \
  --env-file .env.production.local
```

The production seeder is additive and repeatable: it preserves existing demo edits and refuses collisions with real listings. Newly created manager accounts get random temporary passwords, `must_change_password`, and a credentials file under the git-ignored `platform/.private/` directory; that file is created with restrictive permissions where supported and passwords are never printed. Existing manager accounts and passwords are not reset. The fixture usernames use `@hostelghana.test`, so they do not receive email.

Every fixture is visibly marked as a presentation demo. Its checkout stays on a separate simulated provider: it never contacts Paystack, never marks a payment as `paid`, and creates no receipt, ledger revenue, refund or manager payout. Manager deletion archives demo listings from public view rather than hard-deleting them, preserving any linked bookings, reservations, payments and audit history. Staff can restore an archived listing deliberately.

Managers can edit listing details, replace a photo or edit its caption from **My hostels → Edit listing → Photographs**. Replacing an image creates a fresh photo URL to avoid stale browser caches.

Sign-in is rate limited: six failed attempts lock an email for 15 minutes (`auth_throttle`). To clear a
lock while developing, delete the matching `email:<address>` row.

Create more accounts with `npm run admin:create`, `manager:create`, `support:create` and
`ambassador:create`.

## Testing

```bash
npm run typecheck
npm run test:auth-password-change # forced first-login password-change checks for admins and managers
npm run test:e2e:demo            # demo checkout, rejection, and no-money reporting checks
npm run test:e2e                 # full suite against a running app
npm run test:e2e:cleanup         # remove test-prefixed records from the local database
```

The suite registers its own students and managers, drives real HTTP requests, and asserts every
outcome against both the API responses and the database. It covers registration and profile, listing
creation and approval, search filters, the full payment chain, the three reservation packages, manager
allocation, double-allocation protection, settlement, refunds, role isolation, and that all 32
signed-in pages render for their own role.

Run it as an administrator so the admin scenarios are exercised:

```bash
E2E_ADMIN_EMAIL=admin@hostelghana.test E2E_ADMIN_PASSWORD='Admin-Passw0rd-2027' npm run test:e2e
```

## Payments

`lib/payments.ts` is the only place that talks to a provider.

- **Paystack** is used when `PAYSTACK_SECRET_KEY` is set. The webhook signature is verified with
  HMAC-SHA512 before anything is read from it.
- **Sandbox** is used when `PAYMENTS_SANDBOX=1` and no secret key is configured. It is a local test
  provider only; it is refused in Production.
- **Showcase demo** is chosen server-side only for a hostel explicitly marked `is_demo`. It uses a
  separately authenticated simulation endpoint, stores provider `demo` and terminal status `demo`, and
  never marks a payment `paid`, calls Paystack, writes ledger entries, creates a receipt or generates
  manager compensation/payout. Payment reporting and settlement continue to treat it as non-money.

`verifyWithProvider()` is read-only: it reports what the provider says. `finalisePayment()` owns real
provider transitions to `paid` and runs fulfilment exactly once; demo simulations use a separate
transaction that preserves the same non-money boundary.

> Development note: transactions must never borrow a second pooled connection. PGlite serves one
> connection at a time, so a settings or notification read inside an open transaction deadlocks. Read
> settings before opening the transaction and pass `tx` into helpers that write.

## Deploying to Vercel

1. Create a PostgreSQL database (Supabase, Neon, RDS, …) and run the SQL files in
   `supabase/migrations/` in numeric order, or let the application apply them on first request.
   Row Level Security is enabled with no policies, so the public anon keys have no access;
   the server enforces authorisation.
2. Set the environment variables below in the Vercel project (`platform` is the project root).
3. Deploy, then open `/admin/login` and create the first administrator with
   `DATABASE_URL="postgresql://…" npm run admin:create -- --email you@example.org --password "…"`.

### Reset an existing production admin password

The old password cannot be recovered from its stored hash. To rotate an existing admin password, use a private terminal linked to this Vercel project:

```bash
vercel env pull .env.production.local --environment=production
npm run admin:reset -- --email admin@example.org --production --env-file .env.production.local
```

Vercel may replace sensitive variables with the literal `[SENSITIVE]` when pulling them. Never run an admin command with that placeholder. If `DATABASE_URL` is redacted, obtain the PostgreSQL connection URL from the correct production branch in the database provider (for example, Neon) and put it into the local `.env.production.local` file without sharing it. Confirm it is the production database, not a development or preview branch.

The reset command checks that the target is an active admin on a non-loopback database, requires typing `RESET PRODUCTION`, prompts for the new password twice without echoing it, revokes existing sessions, and writes an audit entry. It applies the idempotent password-change schema migration and marks the account as requiring a password change at first sign-in; protected pages and APIs stay blocked until a permanent password is saved. The temporary password must meet the normal policy (at least eight characters, with a letter and a number), and the reset utility never accepts it as a command-line argument. Deploy the updated application before resetting so the first-login gate is active. Keep local environment files out of Git and remove them after the operation. Do not send the database URL or either password in chat.

If the account does not exist in the verified production database, do not insert a row manually or use `admin:create` with a password argument. Use the hidden-prompt bootstrap command instead:

```bash
npm run admin:bootstrap -- --email admin@example.org --production --env-file .env.production.local
```

Bootstrap refuses to replace any existing account, checks the `ADMIN_ALLOWED_EMAILS` allow-list when its value is available locally, requires typing `CREATE PRODUCTION ADMIN`, asks for the administrator's full name, prompts for the temporary password twice without echoing it, applies the password-change migration, sets `must_change_password`, and records an audit entry. If Vercel redacts that allow-list, verify privately in Vercel that the address is allowed. The first sign-in must choose a permanent password. Confirm the database URL points to the correct production database before running it.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Required in production. |
| `NEXT_PUBLIC_APP_URL` | Public origin, used for payment callbacks. |
| `PAYSTACK_SECRET_KEY` | Enables Paystack. Omit to keep the sandbox provider. |
| `PAYSTACK_PUBLIC_KEY` | Public key for the checkout script. |
| `PAYMENTS_SANDBOX` | `1` enables the local test provider outside Production when no secret key is set. |
| `ADMIN_ALLOWED_EMAILS` | Optional comma-separated allow-list of administrator emails. |
| `CRON_SECRET` | Bearer token for the maintenance cron endpoints. |
| `THROTTLE_SALT` | Salt for hashed IPs in sign-in throttling. |

The application applies the schema on first request (guarded by an advisory lock), so a fresh database
works even if the SQL was not run manually. Local PGlite data lives in `.data/pglite` and is git-ignored.

## Structure

```
app/            routes: marketing, auth, student, manager, admin, ambassador, API
components/     client and server components
lib/            database, auth, payments, fulfilment, inventory, ledger, settings
supabase/       the SQL schema
scripts/        dev runner, PGlite server, seeds, account provisioning/reset, e2e suite
```
