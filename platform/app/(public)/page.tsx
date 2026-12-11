import Link from "next/link";
import { query } from "@/lib/db";
import { formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";
import { HomeSearch } from "@/components/HomeSearch";
import { HeroScene } from "@/components/HeroScene";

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
      {/* Hero: search is the primary action, not a slogan. */}
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div aria-hidden="true" className="blueprint" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-8">
          <div className="max-w-2xl">
            <p className={`${ui.label} intro`}>Student accommodation in Ghana</p>
            <h1
              className="intro mt-2 text-3xl font-semibold leading-tight tracking-tight text-ink-950 sm:text-4xl"
              style={{ "--intro-delay": "70ms" } as React.CSSProperties}
            >
              Find a hostel near your campus.
            </h1>
            <p
              className="intro mt-3 text-[15px] leading-relaxed text-ink-600"
              style={{ "--intro-delay": "140ms" } as React.CSSProperties}
            >
              Every hostel is listed by its manager and checked by our team before students can see it. Compare
              room prices and what is free, then book the room you want on the hostel&apos;s page.
            </p>
            <div className="intro mt-6" style={{ "--intro-delay": "210ms" } as React.CSSProperties}>
              <HomeSearch
                universities={universities.map((u) => ({ id: u.id, name: u.name, city: u.city }))}
              />
            </div>
            <p
              className="intro mt-3 text-[13px] leading-relaxed text-ink-500"
              style={{ "--intro-delay": "280ms" } as React.CSSProperties}
            >
              Still waiting on an admission decision?{" "}
              <Link href="/reserve" className="text-teal-700 underline underline-offset-2">
                See how holding a room early works
              </Link>
              .
            </p>
            <dl
              className="intro mt-8 grid max-w-xl grid-cols-3 gap-4 border-t border-line pt-6"
              style={{ "--intro-delay": "350ms" } as React.CSSProperties}
            >
              <div>
                <dt className="text-xs text-ink-500">Universities</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight text-ink-950">{universities.length}</dd>
              </div>
              <div className="border-l border-line pl-4">
                <dt className="text-xs text-ink-500">Approved hostels</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight text-ink-950">{hostels.length}</dd>
              </div>
              <div className="border-l border-line pl-4">
                <dt className="text-xs text-ink-500">Rooms free now</dt>
                <dd className="mt-1 text-xl font-semibold tracking-tight text-teal-800">
                  {Number(roomCount[0]?.count ?? 0)}
                </dd>
              </div>
            </dl>
          </div>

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
        <p className="relative mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-ink-500 sm:px-6">
          Live counts from the platform database. Listings appear only after verification.
        </p>
      </section>

      {/* How booking works */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <h2 className={`${ui.h2} reveal`} data-reveal>
          How booking a room works
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <article className={`${ui.card} reveal card-lift`} data-reveal style={{ "--reveal-delay": "0ms" } as React.CSSProperties}>
            <p className={ui.label}>Step 1</p>
            <span aria-hidden="true" className="rule-grow mt-2 block h-px w-full bg-teal-600/50" />
            <h3 className="mt-3 text-lg font-semibold text-ink-950">Find a hostel near your campus</h3>
            <p className={`${ui.body} mt-2`}>
              Search by university or browse the directory. Every listing is submitted by its manager and
              checked by our team before it appears here.
            </p>
          </article>
          <article className={`${ui.card} reveal card-lift`} data-reveal style={{ "--reveal-delay": "110ms" } as React.CSSProperties}>
            <p className={ui.label}>Step 2</p>
            <span aria-hidden="true" className="rule-grow mt-2 block h-px w-full bg-teal-600/50" />
            <h3 className="mt-3 text-lg font-semibold text-ink-950">Choose a room and your dates</h3>
            <p className={`${ui.body} mt-2`}>
              Each hostel publishes its room categories with the price, how many people a room takes and how
              many rooms are free right now.
            </p>
          </article>
          <article className={`${ui.card} reveal card-lift`} data-reveal style={{ "--reveal-delay": "220ms" } as React.CSSProperties}>
            <p className={ui.label}>Step 3</p>
            <span aria-hidden="true" className="rule-grow mt-2 block h-px w-full bg-teal-600/50" />
            <h3 className="mt-3 text-lg font-semibold text-ink-950">Pay and get your room confirmed</h3>
            <p className={`${ui.body} mt-2`}>
              The room is held for 20 minutes while your payment is verified. You get a booking reference and a
              receipt, and the hostel manager is told the moment it clears.
            </p>
          </article>
        </div>
        <div className="reveal mt-5 flex flex-wrap items-center gap-3" data-reveal style={{ "--reveal-delay": "320ms" } as React.CSSProperties}>
          <Link href={`/hostels`} className={`${ui.btn} sheen`}>
            Browse hostels
          </Link>
          <p className={ui.meta}>
            Arriving before your admission decision?{" "}
            <Link href="/reserve" className="text-teal-700 underline underline-offset-2">
              Read about reserving early
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Universities */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <div className="reveal" data-reveal>
              <h2 className={ui.h2}>Universities and campuses</h2>
              <p className={`${ui.body} mt-1`}>
                Start from a campus to see hostels within walking or short transport distance.
              </p>
            </div>
            <Link href="/universities" className="hidden text-sm font-medium text-teal-700 hover:underline sm:block">
              View all
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {universities.map((university, index) => (
              <Link
                key={university.id}
                href={`/hostels?university=${university.id}`}
                data-reveal
                className="reveal card-lift border border-line bg-surface p-4 hover:border-teal-600"
                style={{ "--reveal-delay": `${index * 70}ms` } as React.CSSProperties}
              >
                <p className="text-sm font-semibold text-ink-950">{university.short_name ?? university.name}</p>
                <p className="mt-0.5 text-xs text-ink-600">{university.name}</p>
                <p className="mt-2 text-xs text-ink-500">
                  {university.city} · {university.campus_count} campus{Number(university.campus_count) === 1 ? "" : "es"}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recently approved hostels */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className={`${ui.h2} reveal`} data-reveal>
            Recently approved hostels
          </h2>
          <Link href="/hostels" className="text-sm font-medium text-teal-700 hover:underline">
            All hostels
          </Link>
        </div>
        {hostels.length === 0 ? (
          <div className="reveal mt-4 border border-dashed border-line-strong bg-surface px-5 py-10 text-center" data-reveal>
            <p className="text-sm font-semibold text-ink-900">No hostels are listed yet</p>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-600">
              Hostels appear here after a manager submits a listing and our team verifies it. Managers can start
              a listing from the manager dashboard.
            </p>
            <Link href="/register?role=manager" className={`${ui.btn} mt-4`}>
              List your hostel
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hostels.map((hostel, index) => (
              <Link
                key={hostel.id}
                href={`/hostels/${hostel.slug}`}
                data-reveal
                className="reveal card-lift group border border-line bg-surface hover:border-teal-600"
                style={{ "--reveal-delay": `${(index % 3) * 90}ms` } as React.CSSProperties}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-paper">
                  {hostel.photo_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/hostels/photo/${hostel.photo_id}`}
                      alt={`${hostel.name} in ${hostel.area}`}
                      className="card-lift-photo h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-ink-400">
                      Photograph not provided
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-ink-950 group-hover:text-teal-800">{hostel.name}</p>
                    <span className="shrink-0 rounded-sm bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">
                      Verified
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-600">
                    {hostel.area}, {hostel.city}
                    {hostel.campus_name ? ` · ${hostel.distance_from_campus_km ?? "—"} km from ${hostel.campus_name}` : ""}
                  </p>
                  <p className="mt-2 text-sm text-ink-900">
                    {hostel.starting_price_minor ? (
                      <>
                        <span className="font-semibold">
                          {formatMoneyShort(Number(hostel.starting_price_minor))}
                        </span>{" "}
                        <span className="text-xs text-ink-500">per room, per year</span>
                      </>
                    ) : (
                      <span className="text-xs text-ink-500">No rooms currently available</span>
                    )}
                  </p>
                  {hostel.facilities.length > 0 && (
                    <p className="mt-2 truncate text-xs text-ink-500">{hostel.facilities.slice(0, 3).join(" · ")}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Trust and how it works */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-3">
          <div className="reveal border-t border-line pt-4" data-reveal>
            <h2 className={ui.h3}>Verified listings</h2>
            <p className={`${ui.body} mt-2`}>
              Managers submit their hostel details, photographs, room categories and prices. Our team checks
              them before a listing becomes publicly visible, and can suspend it if it is inaccurate.
            </p>
          </div>
          <div className="reveal border-t border-line pt-4" data-reveal style={{ "--reveal-delay": "110ms" } as React.CSSProperties}>
            <h2 className={ui.h3}>Payments you can trace</h2>
            <p className={`${ui.body} mt-2`}>
              Payments are processed by Paystack and verified on our server before a booking is confirmed. Each
              payment has a transaction reference and a receipt you can download.
            </p>
          </div>
          <div className="reveal border-t border-line pt-4" data-reveal style={{ "--reveal-delay": "220ms" } as React.CSSProperties}>
            <h2 className={ui.h3}>Support that has the record</h2>
            <p className={`${ui.body} mt-2`}>
              Open a support case from your dashboard. Staff see the booking or reservation it relates to, so you
              do not have to repeat details. Disputes can be escalated to an administrator.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
