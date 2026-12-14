import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { getHostelBySlug, categoriesFor, photosFor, reviewsFor, mapEmbedUrl } from "@/lib/hostel-detail";
import { HostelActions } from "@/components/HostelActions";
import { Breadcrumbs, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney, formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hostel = await getHostelBySlug(slug);
  if (!hostel) return { title: "Hostel not found" };
  return {
    title: `${hostel.name}, ${hostel.area}`,
    description: hostel.description?.slice(0, 158) ?? `Student hostel in ${hostel.area}, ${hostel.city}.`,
  };
}

export default async function HostelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hostel = await getHostelBySlug(slug);
  if (!hostel) notFound();

  const user = await currentUser();
  const isOwner = user?.id === hostel.manager_id;
  if (hostel.status !== "approved" && !isOwner && user?.role !== "admin") {
    redirect("/hostels");
  }

  const [categories, photos, reviews] = await Promise.all([
    categoriesFor(hostel.id, isOwner),
    photosFor(hostel.id),
    reviewsFor(hostel.id),
  ]);

  const availableRooms = categories.reduce((sum, item) => sum + item.available_rooms, 0);
  const amenities = hostel.facilities;
  const rating =
    reviews.length > 0 ? reviews.reduce((sum, review) => sum + review.overall_rating, 0) / reviews.length : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <Breadcrumbs
        items={[
          { href: "/", label: "Home" },
          { href: "/hostels", label: "Hostels" },
          { label: hostel.name },
        ]}
      />

      {hostel.status !== "approved" && (
        <div className={`${ui.banner} mt-4`}>
          This listing is <strong>{hostel.status}</strong> and is only visible to you and platform staff. It will
          not appear in student search until it is approved.
        </div>
      )}

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 reveal" data-reveal="left">
            <div>
              <h1 className={ui.h1}>{hostel.name}</h1>
              <p className={`${ui.body} mt-1`}>
                {hostel.area}, {hostel.city}
                {hostel.campus_name ? ` · ${hostel.distance_from_campus_km ?? "—"} km from ${hostel.campus_name}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge status={hostel.is_demo ? "draft" : "approved"} label={hostel.is_demo ? "Demo listing" : "Verified listing"} />
              {availableRooms > 0 ? (
                <Badge status="confirmed" label={`${availableRooms} rooms available`} />
              ) : (
                <Badge status="closed" label="Fully booked" />
              )}
            </div>
          </div>

          {hostel.is_demo && (
            <div role="note" className="mt-4 border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
              <strong>PRESENTATION DEMO — NOT A REAL HOSTEL.</strong> This listing, room availability, prices and bundled
              photographs are illustrative fixtures, not a verified accommodation offer. The checkout only simulates
              the booking flow: no money is collected, no real room is reserved and no accommodation is guaranteed.
            </div>
          )}

          {/* Gallery: one perspective plane, leaning back a couple of degrees. */}
          <div className="stage mt-4 reveal" data-reveal>
            {photos.length === 0 ? (
              <div className="flex aspect-[16/9] w-full items-center justify-center border border-line bg-surface text-sm text-ink-500">
                The manager has not added photographs yet.
              </div>
            ) : (
              <div
                data-tilt
                data-tilt-strength="4"
                className={`${ui.cardTilt} grid gap-2 ${photos.length > 1 ? "sm:grid-cols-3" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/hostels/photo/${photos[0].id}?v=2`}
                  alt={`${hostel.name} — main photograph`}
                  className={`w-full border border-line object-cover ${photos.length > 1 ? "sm:col-span-2 sm:row-span-2 aspect-[4/3] sm:aspect-auto sm:h-full" : "aspect-[16/9]"}`}
                />
                {photos.slice(1, 3).map((photo) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={photo.id}
                    src={`/api/hostels/photo/${photo.id}?v=2`}
                    alt={photo.caption ?? `${hostel.name} photograph`}
                    className="aspect-[4/3] w-full border border-line object-cover"
                  />
                ))}
              </div>
            )}
          </div>

          <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
            <h2 className={ui.h2}>About this hostel</h2>
            <p className={`${ui.body} mt-2 whitespace-pre-line`}>{hostel.description ?? "The manager has not added a description yet."}</p>
          </section>

          {amenities.length > 0 && (
            <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
              <h2 className={ui.h2}>Facilities</h2>
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {amenities.map((facility) => (
                  <li key={facility} className="flex items-center gap-2 text-sm text-ink-800">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-flame-600" />
                    {facility}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
            <h2 className={ui.h2}>Rooms and prices</h2>
            <p className={`${ui.body} mt-1`}>
              Prices are set by the hostel manager and include the room only. Confirm what is included in the room
              description before paying.
            </p>
            {categories.length === 0 ? (
              <p className="mt-3 text-sm text-ink-600">No room categories have been published yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto border border-line bg-surface">
                <table className={ui.table}>
                  <thead className="bg-paper">
                    <tr>
                      <th className={ui.th}>Category</th>
                      <th className={ui.th}>Sleeps</th>
                      <th className={ui.th}>Price</th>
                      <th className={ui.th}>Available</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr key={category.id}>
                        <td className={ui.td}>
                          <span className="font-medium text-ink-950">{category.name}</span>
                          {category.description && <p className="mt-0.5 text-xs text-ink-500">{category.description}</p>}
                          {category.facilities.length > 0 && (
                            <p className="mt-0.5 text-xs text-ink-500">{category.facilities.join(" · ")}</p>
                          )}
                        </td>
                        <td className={ui.td}>{category.occupancy}</td>
                        <td className={ui.td}>
                          <span className="font-medium">{formatMoney(Number(category.price_minor))}</span>
                          <span className="block text-xs text-ink-500">per {category.billing_period}</span>
                        </td>
                        <td className={ui.td}>{category.available_rooms}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
            <h2 className={ui.h2}>Security</h2>
            <p className={`${ui.body} mt-2`}>
              {hostel.security_information ??
                "The manager has not provided security information. Contact support before paying if security is important to you."}
            </p>
          </section>

          <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
            <h2 className={ui.h2}>Location</h2>
            <p className={`${ui.body} mt-2`}>
              {hostel.address ?? `${hostel.area}, ${hostel.city}`}. The exact room and access instructions are shared
              after a confirmed booking.
            </p>
            {hostel.latitude && hostel.longitude && (
              <div className="mt-3 border border-line">
                <iframe
                  title={`Approximate location of ${hostel.name}`}
                  src={mapEmbedUrl(hostel.latitude, hostel.longitude)}
                  className="h-64 w-full"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            )}
            {hostel.campus_name && (
              <p className={ui.meta + " mt-2"}>
                {hostel.distance_from_campus_km
                  ? `Approximately ${hostel.distance_from_campus_km} km from ${hostel.campus_name} (straight-line distance).`
                  : "Distance from campus has not been recorded."}
              </p>
            )}
          </section>

          {(hostel.house_rules || hostel.check_in_information) && (
            <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
              <h2 className={ui.h2}>House rules and check-in</h2>
              {hostel.house_rules && <p className={`${ui.body} mt-2 whitespace-pre-line`}>{hostel.house_rules}</p>}
              {hostel.check_in_information && (
                <p className={`${ui.body} mt-2 whitespace-pre-line`}>{hostel.check_in_information}</p>
              )}
            </section>
          )}

          <section className="mt-6 border-t border-line pt-5 reveal" data-reveal>
            <h2 className={ui.h2}>Reviews</h2>
            {reviews.length === 0 ? (
              <p className={`${ui.body} mt-2`}>
                No reviews yet. Only students with a completed stay at this hostel can leave a review, so reviews
                cannot be bought or fabricated.
              </p>
            ) : (
              <>
                <p className={`${ui.body} mt-2`}>
                  <span className="font-semibold text-ink-950">{rating?.toFixed(1)} / 5</span> from {reviews.length}{" "}
                  verified stay{reviews.length === 1 ? "" : "s"}.
                </p>
                <ul className="mt-3 space-y-3">
                  {reviews.map((review) => (
                    <li key={review.id} className="border border-line bg-surface p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-ink-900">
                          {review.first_name} · {"★".repeat(review.overall_rating)}
                          <span className="text-ink-400">{"★".repeat(5 - review.overall_rating)}</span>
                        </p>
                        <span className="text-xs text-ink-500">{formatDate(review.created_at)}</span>
                      </div>
                      {review.comment && <p className="mt-1.5 text-sm leading-relaxed text-ink-700">{review.comment}</p>}
                      <p className="mt-1.5 text-[11px] text-ink-500">
                        Cleanliness {review.cleanliness_rating ?? "—"} · Security {review.security_rating ?? "—"} ·
                        Location {review.location_rating ?? "—"} · Facilities {review.facilities_rating ?? "—"}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        {/* Sticky action panel */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          {hostel.status === "approved" && categories.length > 0 ? (
            <HostelActions
              hostelId={hostel.id}
              hostelName={hostel.name}
              categories={categories.map((category) => ({ ...category, price_minor: String(category.price_minor) }))}
              isSignedIn={Boolean(user)}
              isStudent={user?.role === "student"}
              isDemo={hostel.is_demo}
            />
          ) : (
            <div className={ui.card}>
              <p className="text-sm font-semibold text-ink-950">Not accepting bookings</p>
              <p className={`${ui.body} mt-1.5`}>
                {hostel.status !== "approved"
                  ? "This listing is awaiting verification."
                  : "The manager has not published room categories yet."}
              </p>
            </div>
          )}

          <div className="mt-3 border border-line bg-surface p-4">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Available rooms</dt>
                <dd className="font-medium text-ink-900">{availableRooms}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Cheapest room</dt>
                <dd className="font-medium text-ink-900">
                  {categories.length > 0
                    ? formatMoneyShort(Math.min(...categories.map((item) => Number(item.price_minor))))
                    : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Managed by</dt>
                <dd className="font-medium text-ink-900">{hostel.is_demo ? "Demo manager" : "Verified manager"}</dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-500">
              Questions about this hostel?{" "}
              <Link href="/support" className="text-flame-700 underline underline-offset-2">
                Contact support
              </Link>
              . Do not pay a hostel manager outside this platform.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function HostelUnavailable() {
  return <EmptyState title="This hostel is not available" description="It may have been suspended or returned to draft." />;
}
