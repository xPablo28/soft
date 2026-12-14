import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "My bookings" };

export default async function BookingsPage() {
  const user = await requireUser(["student"]);
  const bookings = await query<{
    id: string;
    booking_ref: string;
    status: string;
    accommodation_start: string;
    accommodation_end: string;
    total_minor: string;
    room_number: string | null;
    hostel_name: string;
    hostel_area: string;
    category_name: string;
    occupancy: number;
    hostel_is_demo: boolean;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.room_number, h.name as hostel_name, h.area as hostel_area,
            rc.name as category_name, rc.occupancy, h.is_demo as hostel_is_demo
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
      where b.student_id = $1
      order by b.created_at desc`,
    [user.id],
  );

  const live = bookings.filter((item) => ["confirmed", "checked_in"].includes(item.status));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bookings"
        title="My accommodation bookings"
        description="Real bookings require verified payment. Clearly labelled presentation demos are simulated only; no money or real accommodation is involved."
        actions={<Link href="/hostels" className={ui.btn}>Book another room</Link>}
      />

      {bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="Find a verified hostel near your campus and book a room for the academic year. Rooms are held during checkout and released automatically if payment fails."
          action={{ href: "/hostels", label: "Find a hostel" }}
        />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-ink-600">
            {live.length} active · {bookings.length - live.length} closed
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {bookings.map((booking) => (
              <article key={booking.id} className="border border-line bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-950">{booking.hostel_name}</p>
                    {booking.hostel_is_demo && <p className="mt-1 text-[11px] font-semibold text-amber-ink">PRESENTATION DEMO — NOT A REAL BOOKING</p>}
                    <p className="mt-0.5 text-xs text-ink-500">
                      {booking.hostel_area} · {booking.category_name} · sleeps {booking.occupancy}
                    </p>
                  </div>
                  <Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status]} />
                </div>
                <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Booking reference</dt>
                    <dd className="font-mono text-xs text-ink-900">{booking.booking_ref}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Accommodation period</dt>
                    <dd className="text-ink-900">
                      {formatDate(booking.accommodation_start)} – {formatDate(booking.accommodation_end)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Room</dt>
                    <dd className="text-ink-900">{booking.room_number ?? "Assigned at check-in"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">{booking.hostel_is_demo ? "Illustrative price — not paid" : "Total paid"}</dt>
                    <dd className="font-semibold text-ink-950">{formatMoney(Number(booking.total_minor))}</dd>
                  </div>
                </dl>
                <Link href={`/student/bookings/${booking.id}`} className={`${ui.btnSecondary} mt-3 w-full`}>
                  {booking.hostel_is_demo ? "View demo record" : "View booking and receipt"}
                </Link>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
