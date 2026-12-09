import Link from "next/link";
import { query } from "@/lib/db";
import { formatMoneyShort } from "@/lib/money";
import { RESERVATION_PACKAGES } from "@/lib/areas";
import { ui } from "@/lib/ui";
import { HomeSearch } from "@/components/HomeSearch";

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
      <section className="border-b border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="max-w-2xl">
            <p className={ui.label}>Student accommodation in Ghana</p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-ink-950 sm:text-4xl">
              Find a hostel near your campus, and reserve it before admission.
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
              Every hostel is listed by its manager and checked by our team before students can see it.
              Book a room for the academic year, or hold a room while you wait for your admission decision.
            </p>
          </div>
          <div className="mt-7">
            <HomeSearch
              universities={universities.map((u) => ({ id: u.id, name: u.name, city: u.city }))}
            />
          </div>
          <dl className="mt-8 grid max-w-2xl grid-cols-2 gap-6 border-t border-line pt-6 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-ink-500">Universities in the directory</dt>
              <dd className="mt-1 text-lg font-semibold text-ink-950">{universities.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Approved hostels</dt>
              <dd className="mt-1 text-lg font-semibold text-ink-950">{hostels.length < 6 ? hostels.length : hostels.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Rooms currently available</dt>
              <dd className="mt-1 text-lg font-semibold text-ink-950">{Number(roomCount[0]?.count ?? 0)}</dd>
            </div>
          </dl>
          <p className={ui.meta + " mt-2"}>
            Live counts from the platform database. Listings appear only after verification.
          </p>
        </div>
      </section>

      {/* Two ways to secure a room */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <h2 className={ui.h2}>Two ways to secure your accommodation</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <article className={ui.card}>
            <p className={ui.label}>Mode A</p>
            <h3 className="mt-1 text-lg font-semibold text-ink-950">Book a room now</h3>
            <p className={`${ui.body} mt-2`}>
              For students who already have admission. Compare verified hostels, choose a room category and pay
              the accommodation price. The room is locked while your payment is verified, and confirmed only
              when the provider confirms it.
            </p>
            <ul className="mt-4 space-y-1.5 text-sm text-ink-700">
              <li>Room held during payment, released automatically if payment fails</li>
              <li>Booking reference and receipt in your dashboard</li>
              <li>Hostel manager notified the moment payment clears</li>
            </ul>
            <Link href="/hostels" className={`${ui.btn} mt-5`}>
              Browse hostels
            </Link>
          </article>
          <article className={`${ui.card} border-teal-600/40`}>
            <div className="flex items-center justify-between gap-3">
              <p className={ui.label}>Mode B — advance reservation</p>
              <span className="rounded-sm bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
                Before admission
              </span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-ink-950">Reserve while you wait</h3>
            <p className={`${ui.body} mt-2`}>
              Reserve a room near your preferred university before your admission decision arrives. Choose a
              reservation period; the hostel manager confirms the allocation, and you keep the reservation
              until it expires.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {RESERVATION_PACKAGES.map((pkg) => (
                <div
                  key={pkg.code}
                  className={`border p-3 ${pkg.recommended ? "border-teal-600 bg-teal-50/50" : "border-line"}`}
                >
                  <p className="text-xs font-medium text-ink-600">{pkg.label}</p>
                  <p className="mt-1 text-lg font-semibold text-ink-950">{formatMoneyShort(pkg.amountMinor)}</p>
                  {pkg.recommended && <p className="mt-0.5 text-[11px] font-semibold text-teal-800">Best value</p>}
                </div>
              ))}
            </div>
            <Link href="/reserve" className={`${ui.btn} mt-5`}>
              Start a reservation
            </Link>
          </article>
        </div>
      </section>

      {/* Universities */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <div>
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
            {universities.map((university) => (
              <Link
                key={university.id}
                href={`/hostels?university=${university.id}`}
                className="border border-line bg-surface p-4 hover:border-teal-600"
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
          <h2 className={ui.h2}>Recently approved hostels</h2>
          <Link href="/hostels" className="text-sm font-medium text-teal-700 hover:underline">
            All hostels
          </Link>
        </div>
        {hostels.length === 0 ? (
          <div className="mt-4 border border-dashed border-line-strong bg-surface px-5 py-10 text-center">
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
            {hostels.map((hostel) => (
              <Link
                key={hostel.id}
                href={`/hostels/${hostel.slug}`}
                className="group border border-line bg-surface hover:border-teal-600"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-paper">
                  {hostel.photo_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/hostels/photo/${hostel.photo_id}`}
                      alt={`${hostel.name} in ${hostel.area}`}
                      className="h-full w-full object-cover"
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
          <div>
            <h2 className={ui.h3}>Verified listings</h2>
            <p className={`${ui.body} mt-2`}>
              Managers submit their hostel details, photographs, room categories and prices. Our team checks
              them before a listing becomes publicly visible, and can suspend it if it is inaccurate.
            </p>
          </div>
          <div>
            <h2 className={ui.h3}>Payments you can trace</h2>
            <p className={`${ui.body} mt-2`}>
              Payments are processed by Paystack and verified on our server before a booking is confirmed. Each
              payment has a transaction reference and a receipt you can download.
            </p>
          </div>
          <div>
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
