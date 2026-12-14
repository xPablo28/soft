import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";
import { ReviewForm } from "@/components/ReviewForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking" };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["student"]);
  const { id } = await params;

  const booking = await queryOne<{
    id: string;
    booking_ref: string;
    status: string;
    accommodation_start: string;
    accommodation_end: string;
    billing_period: string;
    total_minor: string;
    room_number: string | null;
    check_in_code: string | null;
    created_at: string;
    confirmed_at: string | null;
    student_notes: string | null;
    hostel_id: string;
    hostel_name: string;
    hostel_slug: string;
    hostel_area: string;
    hostel_city: string;
    hostel_address: string | null;
    check_in_information: string | null;
    category_name: string;
    occupancy: number;
    campus_name: string | null;
    payment_ref: string | null;
    payment_status: string | null;
    payment_channel: string | null;
    payment_paid_at: string | null;
    hostel_is_demo: boolean;
    review_id: string | null;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.billing_period, b.total_minor::text, b.room_number, b.check_in_code, b.created_at, b.confirmed_at,
            b.student_notes,
            h.id as hostel_id, h.name as hostel_name, h.slug as hostel_slug, h.area as hostel_area,
            h.city as hostel_city, h.address as hostel_address, h.check_in_information, h.is_demo as hostel_is_demo,
            rc.name as category_name, rc.occupancy, c.name as campus_name,
            p.transaction_ref as payment_ref, p.status as payment_status, p.channel as payment_channel, p.paid_at as payment_paid_at,
            (select r.id from reviews r where r.booking_id = b.id) as review_id
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       left join campuses c on c.id = h.campus_id
       left join payments p on p.id = b.payment_id
      where b.id = $1 and b.student_id = $2`,
    [id, user.id],
  );
  if (!booking) notFound();

  const canReview =
    !booking.hostel_is_demo &&
    ["completed", "checked_in"].includes(booking.status) &&
    !booking.review_id &&
    new Date(booking.accommodation_start) <= new Date();

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { href: "/student", label: "Dashboard" },
          { href: "/student/bookings", label: "Bookings" },
          { label: booking.booking_ref },
        ]}
      />
      <PageHeader
        eyebrow={booking.booking_ref}
        title={booking.hostel_name}
        description={`${booking.category_name} · ${booking.hostel_area}, ${booking.hostel_city}`}
        actions={<Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status]} />}
      />

      {booking.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NOT A REAL BOOKING.</strong> No money was collected and no real accommodation is reserved.
        </div>
      )}

      {booking.status === "pending_payment" && (
        <div className={ui.banner}>
          <p className="font-semibold text-ink-950">
            {booking.hostel_is_demo ? "Demo checkout not completed" : "Payment not confirmed"}
          </p>
          <p className="mt-1">
            {booking.hostel_is_demo
              ? "This is a presentation-only flow. No money has been collected and no real accommodation is reserved."
              : "The room is held for a short time while payment is verified. If payment fails, the room is released automatically and you are not charged."}
          </p>
          {booking.payment_ref && (
            <Link href={`/pay/return?reference=${booking.payment_ref}`} className={`${ui.btn} mt-3`}>
              {booking.hostel_is_demo ? "Return to demo checkout" : "Check payment status"}
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className={ui.card}>
          <h2 className={ui.h2}>Booking details</h2>
          <div className="mt-3">
            <DefinitionList
              items={[
                { label: "Booking reference", value: <span className="font-mono text-xs">{booking.booking_ref}</span> },
                { label: "Hostel", value: <Link href={`/hostels/${booking.hostel_slug}`} className="text-flame-700 hover:underline">{booking.hostel_name}</Link> },
                { label: "Room category", value: `${booking.category_name} · sleeps ${booking.occupancy}` },
                { label: "Room", value: booking.room_number ?? "Assigned at check-in" },
                { label: "Campus", value: booking.campus_name ?? "—" },
                { label: "Accommodation period", value: `${formatDate(booking.accommodation_start)} – ${formatDate(booking.accommodation_end)}` },
                { label: "Billing period", value: `Per ${booking.billing_period}` },
                { label: booking.hostel_is_demo ? "Illustrative price — not paid" : "Total paid", value: <span className="font-semibold">{formatMoney(Number(booking.total_minor))}</span> },
                { label: "Booked", value: formatDateTime(booking.created_at) },
                { label: "Confirmed", value: booking.confirmed_at ? formatDateTime(booking.confirmed_at) : "—" },
                { label: "Check-in code", value: booking.check_in_code ? <span className="font-mono text-sm tracking-widest">{booking.check_in_code}</span> : "—" },
                { label: "Notes to the hostel", value: booking.student_notes ?? "—" },
              ]}
            />
          </div>

          {booking.check_in_information && (
            <div className="mt-4 border-t border-line pt-4">
              <h3 className={ui.h3}>Check-in information</h3>
              <p className={`${ui.body} mt-1.5 whitespace-pre-line`}>{booking.check_in_information}</p>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Link href="/student/support" className={ui.btnSecondary}>Report a problem</Link>
            <Link href={`/messages/new?booking=${booking.id}`} className={ui.btnSecondary}>Message the hostel</Link>
          </div>
        </section>

        <aside className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h3}>{booking.hostel_is_demo ? "Demo checkout" : "Payment receipt"}</h2>
            {booking.hostel_is_demo ? (
              <p className={`${ui.body} mt-1.5`}>
                Status: {booking.payment_status === "demo" ? "simulated — not paid" : booking.payment_status ?? "not started"}.
                No money was collected; this record has no payment receipt.
              </p>
            ) : booking.payment_ref && booking.payment_paid_at ? (
              <>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Transaction</dt>
                    <dd className="font-mono text-xs">{booking.payment_ref}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Paid</dt>
                    <dd>{formatDateTime(booking.payment_paid_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-500">Method</dt>
                    <dd className="capitalize">{booking.payment_channel?.replace(/_/g, " ") ?? "—"}</dd>
                  </div>
                </dl>
                <a
                  href={`/api/receipts/booking/${booking.id}`}
                  className={`${ui.btnSecondary} mt-3 w-full`}
                >
                  Download receipt (PDF-ready HTML)
                </a>
              </>
            ) : (
              <p className={`${ui.body} mt-1.5`}>A receipt appears here once payment is confirmed.</p>
            )}
          </section>

          {canReview && (
            <ReviewForm bookingId={booking.id} hostelName={booking.hostel_name} />
          )}

          <section className={ui.card}>
            <h2 className={ui.h3}>{booking.hostel_is_demo ? "Presentation record" : "Your money is protected"}</h2>
            <p className={`${ui.body} mt-1.5`}>
              {booking.hostel_is_demo
                ? "This is a database record for demonstrating the interface only. It does not represent real accommodation or a financial transaction."
                : "Accommodation payments are collected through the platform and settled to the hostel manager after the booking. If the hostel cannot provide the room, open a support case and the payment is refunded."}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
