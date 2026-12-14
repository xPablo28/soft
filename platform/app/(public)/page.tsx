import Link from "next/link";
import { query } from "@/lib/db";
import { formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";
import { HomeSearch } from "@/components/HomeSearch";
import { HeroScene } from "@/components/HeroScene";
import { SiteTour } from "@/components/SiteTour";
import { Overture } from "@/components/Overture";

export const dynamic = "force-dynamic";

type FeaturedHostel = {
  id: string;
  slug: string;
  name: string;
  area: string;
  city: string;
  distance_from_campus_km: string | null;
  starting_price_minor: string | null;
  campus_name: string | null;
  university_short: string | null;
  photo_id: string | null;
  facilities: string[];
};

export default async function HomePage() {
  const [universities, hostels] = await Promise.all([
    query<{ id: string; name: string; short_name: string | null; city: string; campus_count: string }>(
      `select u.id, u.name, u.short_name, u.city, count(c.id)::text as campus_count
         from universities u left join campuses c on c.university_id = u.id and c.is_active
        where u.is_active
        group by u.id order by u.name`,
    ),
    query<FeaturedHostel>(
      `select h.id, h.slug, h.name, h.area, h.city, h.distance_from_campus_km,
              (select min(rc.price_minor)::text from room_categories rc
                where rc.hostel_id = h.id and rc.is_active and rc.available_rooms > 0) as starting_price_minor,
              c.name as campus_name, u.short_name as university_short,
              (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order limit 1) as photo_id,
              h.facilities
         from hostels h
         left join campuses c on c.id = h.campus_id
         left join universities u on u.id = c.university_id
        where h.status = 'approved'
        order by h.approved_at desc nulls last
        limit 6`,
    ),
  ]);

  const roomCount = await query<{ count: string }>(
    `select coalesce(sum(rc.available_rooms), 0)::text as count
       from room_categories rc join hostels h on h.id = rc.hostel_id
      where h.status = 'approved' and rc.is_active`,
  );

  return (
    <>
      <Overture />

      {/* Hero: the dark anchor of the page. Search is the primary action. */}
      <section className="relative overflow-hidden border-b border-ink-950 bg-ink-950 text-paper">
        <div aria-hidden="true" className="blueprint" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-flame-700/12 blur-[120px]"
        />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)] lg:gap-10">
          <div className="max-w-2xl">
            <p className="intro eyebrow !text-paper/45">Student accommodation in Ghana</p>
            <h1
              className="intro display mt-5 text-[2.6rem] text-paper sm:text-[3.6rem] lg:text-[4rem]"
              style={{ "--intro-delay": "70ms" } as React.CSSProperties}
            >
              Find a hostel
              <br />
              near your campus<span className="text-flame-700">.</span>
            </h1>
            <p
              className="intro mt-5 max-w-lg text-[15px] leading-relaxed text-paper/65"
              style={{ "--intro-delay": "140ms" } as React.CSSProperties}
            >
              Every hostel is listed by its manager and checked by our team before students can see it. Compare
              room prices and what is free, then book the room you want on the hostel&apos;s page.
            </p>
            <div className="intro mt-8" style={{ "--intro-delay": "210ms" } as React.CSSProperties}>
              <HomeSearch
                universities={universities.map((u) => ({ id: u.id, name: u.name, city: u.city }))}
              />
            </div>
            <p
              className="intro mt-4 text-[13px] leading-relaxed text-paper/45"
              style={{ "--intro-delay": "280ms" } as React.CSSProperties}
            >
              Still waiting on an admission decision?{" "}
              <Link href="/reserve" className="text-flame-100 underline decoration-flame-700/60 underline-offset-4 hover:text-flame-600">
                See how holding a room early works
              </Link>
              .
            </p>
            <dl
              className="intro mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/15 pt-6"
              style={{ "--intro-delay": "350ms" } as React.CSSProperties}
            >
              <div>
                <dt className="text-[0.65rem] font-medium uppercase tracking-[0.14em] text-paper/40">Universities</dt>
                <dd className="mt-1.5 text-2xl font-semibold tracking-tight text-paper">{universities.length}</dd>
              </div>
              <div className="border-l border-white/15 pl-4">
                <dt className="text-[0.65rem] font-medium uppercase tracking-[0.14em] text-paper/40">Approved hostels</dt>
                <dd className="mt-1.5 text-2xl font-semibold tracking-tight text-paper">{hostels.length}</dd>
              </div>
              <div className="border-l border-white/15 pl-4">
                <dt className="text-[0.65rem] font-medium uppercase tracking-[0.14em] text-paper/40">Rooms free now</dt>
                <dd className="mt-1.5 text-2xl font-semibold tracking-tight text-flame-600">
                  {Number(roomCount[0]?.count ?? 0)}
                </dd>
              </div>
            </dl>
          </div>

          <div data-parallax className="will-change-transform">
            <div className="intro" style={{ "--intro-delay": "180ms" } as React.CSSProperties}>
              <HeroScene
              rooms={Number(roomCount[0]?.count ?? 0)}
              photos={hostels
                .filter((hostel): hostel is FeaturedHostel & { photo_id: string } => Boolean(hostel.photo_id))
                .map((hostel) => ({
                  slug: hostel.slug,
                  photoId: hostel.photo_id,
                  name: hostel.name,
                  area: hostel.area,
                  city: hostel.city,
                  distance: hostel.distance_from_campus_km,
                  price: hostel.starting_price_minor
                    ? formatMoneyShort(Number(hostel.starting_price_minor))
                    : null,
                }))}
              />
            </div>
          </div>
        </div>
        <p className="relative mx-auto w-full max-w-6xl px-4 pb-9 text-[11px] tracking-wide text-paper/30 sm:px-6">
          Live counts from the platform database. Listings appear only after verification.
        </p>
      </section>

      {/* The walkthrough is a popup, not a section of its own. */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <p className="text-sm text-ink-600">
            First time here? Take the three-step walkthrough of how booking a room works.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SiteTour />
            <noscript>
              <span className="text-xs text-ink-600">
                Find a hostel, choose a room and your dates, then pay — the room is held for 20 minutes while
                payment is verified.
              </span>
            </noscript>
            <Link href="/hostels" className="arrow-link text-sm font-medium text-ink-950 hover:text-flame-700">
              Browse hostels
              <Arrow />
            </Link>
          </div>
        </div>
      </section>

      {/* 01 — Universities, as an index of rows. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="rule-top flex items-end justify-between gap-4 pt-5">
          <div className="reveal" data-reveal>
            <span className="eyebrow">01 — Where students study</span>
            <h2 className="display mt-3 text-[1.9rem] text-ink-950 sm:text-[2.5rem]">Universities and campuses</h2>
          </div>
          <Link href="/universities" className="arrow-link hidden shrink-0 whitespace-nowrap text-sm text-ink-700 hover:text-ink-950 sm:inline-flex">
            View all
            <Arrow />
          </Link>
        </div>

        <div className="mt-7">
          {universities.map((university, index) => (
            <Link
              key={university.id}
              href={`/hostels?university=${university.id}`}
              data-reveal
              className="reveal index-row group"
              style={{ "--reveal-delay": `${index * 60}ms` } as React.CSSProperties}
            >
              <span className="numeral numeral-ghost w-12 shrink-0 text-[1.6rem]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold tracking-tight text-ink-950">
                  {university.name}
                </span>
                <span className="mt-0.5 block text-xs text-ink-500">
                  {university.short_name ? `${university.short_name} · ` : ""}
                  {university.city} · {university.campus_count} campus
                  {Number(university.campus_count) === 1 ? "" : "es"}
                </span>
              </span>
              <span className="text-ink-400 transition-colors group-hover:text-flame-700">
                <Arrow />
              </span>
            </Link>
          ))}
        </div>

        <Link href="/universities" className="arrow-link mt-5 inline-flex text-sm text-ink-700 hover:text-ink-950 sm:hidden">
          View all universities
          <Arrow />
        </Link>
      </section>

      {/* 02 — Recently approved hostels: image-led rows, numerals, ember price. */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="flex items-end justify-between gap-4">
            <div className="reveal" data-reveal>
              <span className="eyebrow">02 — Just verified</span>
              <h2 className="display mt-3 text-[1.9rem] text-ink-950 sm:text-[2.5rem]">Recently approved hostels</h2>
            </div>
            <Link href="/hostels" className="arrow-link shrink-0 whitespace-nowrap text-sm text-ink-700 hover:text-ink-950">
              All hostels
              <Arrow />
            </Link>
          </div>

          {hostels.length === 0 ? (
            <div className="reveal mt-8 border border-dashed border-line-strong px-5 py-12 text-center" data-reveal>
              <p className="text-sm font-semibold text-ink-900">No hostels are listed yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-600">
                Hostels appear here after a manager submits a listing and our team verifies it. Managers can start
                a listing from the manager dashboard.
              </p>
              <Link href="/register?role=manager" className={`${ui.btn} mt-5`}>
                List your hostel
              </Link>
            </div>
          ) : (
            <div className="mt-7 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {hostels.map((hostel, index) => (
                <Link
                  key={hostel.id}
                  href={`/hostels/${hostel.slug}`}
                  data-reveal
                  className="reveal group block"
                  style={{ "--reveal-delay": `${(index % 3) * 90}ms` } as React.CSSProperties}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-paper-deep">
                    {hostel.photo_id ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/hostels/photo/${hostel.photo_id}?v=2`}
                        alt={`${hostel.name} in ${hostel.area}`}
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-ink-400">
                        Photograph not provided
                      </div>
                    )}
                    <span className="absolute left-0 top-0 bg-ink-950/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3 border-t border-line pt-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold tracking-tight text-ink-950 group-hover:text-flame-800">
                        {hostel.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-500">
                        {hostel.area}, {hostel.city}
                        {hostel.campus_name ? ` · ${hostel.distance_from_campus_km ?? "—"} km` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.1em] text-flame-700">
                      Verified
                    </span>
                  </div>

                  <p className="mt-2 flex items-baseline gap-1.5">
                    {hostel.starting_price_minor ? (
                      <>
                        <span className="text-base font-semibold text-ink-950">
                          {formatMoneyShort(Number(hostel.starting_price_minor))}
                        </span>
                        <span className="text-[11px] text-ink-500">per room, per year</span>
                      </>
                    ) : (
                      <span className="text-xs text-ink-500">No rooms currently available</span>
                    )}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* The story. A tall section pins a single stage while three steps take
          turns in it, so scrolling reads as a guided walk rather than a wall
          of copy. Every number here is the platform's own behaviour. */}
      <section data-story data-story-steps="3" className="story">
        <div className="story-sticky">
          <div aria-hidden="true" className="blueprint" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-flame-700/10 blur-[130px]"
          />

          {[
            {
              n: 1,
              title: "You see the room",
              body: "Photographs, the price in cedis, what is free right now, and how far the gate is from your campus. Not a brochure — the listing the manager submitted.",
              meta: ["Real photographs", "Live availability", "Price per year"],
            },
            {
              n: 2,
              title: "You take it",
              body: "One button holds the room for twenty minutes while the payment clears. Nobody else can book it in that window, and you are told the moment it does.",
              meta: ["20-minute hold", "Paystack verified", "Receipt in your dashboard"],
            },
            {
              n: 3,
              title: "You move in",
              body: "The manager is told the booking cleared. Your reference and receipt sit in your dashboard, and the support line answers if anything goes wrong.",
              meta: ["Booking reference", "Manager notified", "059 250 2876"],
            },
          ].map((step) => (
            <article
              key={step.n}
              className="story-step"
              data-story-step={step.n}
              data-active={step.n === 1}
            >
              <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
                <div className="story-numeral text-center lg:text-left">
                  {String(step.n).padStart(2, "0")}
                </div>
                <div>
                  <span className="eyebrow !text-paper/40">Step {step.n} of 3</span>
                  <h2 className="display mt-4 text-[2.2rem] text-paper sm:text-[3.1rem]">{step.title}</h2>
                  <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-paper/60">{step.body}</p>
                  <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/15 pt-5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-paper/45">
                    {step.meta.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-1 w-1 rounded-full bg-flame-700" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}

          <div className="story-rail" aria-hidden="true">
            <div className="story-rail-fill" />
          </div>
        </div>
      </section>

      {/* 03 — The promise, in three numbered columns. */}
      <section className="bg-ink-950 text-paper">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <span className="eyebrow !text-paper/40">03 — Why students trust the listings</span>
          <div className="mt-8 grid gap-10 lg:grid-cols-3">
            {[
              {
                title: "Verified listings",
                body:
                  "Managers submit their hostel details, photographs, room categories and prices. Our team checks them before a listing becomes publicly visible, and can suspend it if it is inaccurate.",
              },
              {
                title: "Payments you can trace",
                body:
                  "Payments are processed by Paystack and verified on our server before a booking is confirmed. Each payment has a transaction reference and a receipt you can download.",
              },
              {
                title: "Support that has the record",
                body:
                  "Open a support case from your dashboard. Staff see the booking or reservation it relates to, so you do not have to repeat details. Disputes can be escalated to an administrator.",
              },
            ].map((item, index) => (
              <div
                key={item.title}
                className="reveal border-t border-white/20 pt-5"
                data-reveal
                style={{ "--reveal-delay": `${index * 110}ms` } as React.CSSProperties}
              >
                <span className="numeral block text-[2.2rem] text-flame-700">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h2 className="mt-2 text-base font-semibold tracking-tight text-paper">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-paper/60">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
