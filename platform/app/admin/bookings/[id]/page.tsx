import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { BookingAdminActions } from "@/components/BookingAdminActions";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking" };

export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { id } = await params;

  const booking = await queryOne<{
    id: string; booking_ref: string; status: string; accommodation_start: string; accommodation_end: string;
    total_minor: string; platform_commission_minor: string; manager_payout_minor: string; check_in_code: string | null;
    created_at: string; confirmed_at: string | null; hold_expires_at: string | null; settlement_id: string | null;
    student_notes: string | null; ambassador_id: string | null; ambassador_code: string | null;
    student_name: string; student_email: string; student_ref: string | null; hostel_name: string; hostel_id: string;
    manager_name: string; manager_id: string; category_name: string; room_number: string | null;
    payment_id: string | null; payment_ref: string | null; payment_status: string | null; payment_channel: string | null;
    hostel_is_demo: boolean;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.platform_commission_minor::text, b.manager_payout_minor::text, b.check_in_code,
            b.created_at, b.confirmed_at, b.hold_expires_at, b.settlement_id, b.student_notes,
            b.ambassador_id, b.ambassador_code,
            su.full_name as student_name, su.email as student_email, sp.student_ref,
            h.name as hostel_name, h.id as hostel_id, h.is_demo as hostel_is_demo, mu.full_name as manager_name, mu.id as manager_id,
            rc.name as category_name, b.room_number,
            p.id as payment_id, p.transaction_ref as payment_ref, p.status as payment_status, p.channel as payment_channel
       from bookings b
       join hostels h on h.id = b.hostel_id
       join users mu on mu.id = h.manager_id
       join users su on su.id = b.student_id
       join room_categories rc on rc.id = b.room_category_id
       left join student_profiles sp on sp.user_id = b.student_id
       left join payments p on p.id = b.payment_id
      where b.id = $1`,
    [id],
  );
  if (!booking) notFound();

  const [refunds, events] = await Promise.all([
    query<{ id: string; refund_ref: string; amount_minor: string; status: string; created_at: string }>(
      "select id, refund_ref, amount_minor::text, status, created_at from refunds where booking_id = $1 order by created_at desc",
      [booking.id],
    ),
    query<{ id: string; action: string; actor_role: string | null; created_at: string }>(
      "select id, action, actor_role, created_at from audit_logs where entity_type = 'booking' and entity_id = $1 order by created_at desc limit 20",
      [booking.id],
    ),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/bookings", label: "Bookings" }, { label: booking.booking_ref }]} />
      <PageHeader
        eyebrow={booking.booking_ref}
        title={`${booking.hostel_name} · ${booking.category_name}`}
        description={`Booked ${formatDateTime(booking.created_at)}`}
        actions={<Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status] ?? booking.status} />}
      />
      {booking.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NOT PAID.</strong> The booking flow was simulated. No payment, ledger entry or manager payout was created.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Booking</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Student", value: `${booking.student_name} · ${booking.student_email} (${booking.student_ref ?? "—"})` },
                  { label: "Hostel", value: <a href={`/admin/hostels/${booking.hostel_id}`} className="text-flame-700 underline underline-offset-2">{booking.hostel_name}</a> },
                  { label: "Manager", value: booking.manager_name },
                  { label: "Room", value: `${booking.category_name} · room ${booking.room_number ?? "—"}` },
                  { label: "Stay", value: `${formatDate(booking.accommodation_start)} – ${formatDate(booking.accommodation_end)}` },
                  { label: booking.hostel_is_demo ? "Illustrative amount — not paid" : "Paid", value: formatMoney(Number(booking.total_minor)) },
                  { label: "Payment", value: booking.payment_ref ? `${booking.payment_ref} · ${booking.payment_status} · ${booking.payment_channel ?? "—"}` : "No payment" },
                  { label: "Confirmed", value: booking.confirmed_at ? formatDateTime(booking.confirmed_at) : "Not confirmed" },
                  { label: "Hold expires", value: booking.hold_expires_at ? formatDateTime(booking.hold_expires_at) : "—" },
                  { label: "Check-in code", value: <span className="font-mono">{booking.check_in_code ?? "—"}</span> },
                  { label: "Ambassador", value: booking.ambassador_code ?? "None" },
                  { label: "Student notes", value: booking.student_notes ?? "—" },
                ]}
              />
            </div>
          </section>

          {isAdmin && (
            <section className={ui.card}>
              <h2 className={ui.h2}>{booking.hostel_is_demo ? "Demo amounts — no money moved" : "Money"}</h2>
              <dl className="mt-2 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-ink-500">{booking.hostel_is_demo ? "Illustrative amount" : "Total paid"}</dt><dd>{formatMoney(Number(booking.total_minor))}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{booking.hostel_is_demo ? "Demo commission — none" : "Platform commission"}</dt><dd>{formatMoney(Number(booking.platform_commission_minor))}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{booking.hostel_is_demo ? "Manager payout — none" : "Manager payout"}</dt><dd>{formatMoney(Number(booking.manager_payout_minor))}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{booking.hostel_is_demo ? "Settlement — none" : "Settlement"}</dt><dd>{booking.settlement_id ? "Included in a settlement" : booking.hostel_is_demo ? "No payout settlement" : "Not settled"}</dd></div>
              </dl>
            </section>
          )}

          <section className={ui.card}>
            <h2 className={ui.h2}>History</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {events.length === 0 && <li className="text-ink-500">No recorded events.</li>}
              {events.map((event) => (
                <li key={event.id} className="flex items-baseline justify-between gap-2 border-b border-line pb-1.5">
                  <span><span className="font-medium text-ink-900">{event.action}</span>{event.actor_role && <span className="text-ink-500"> · {event.actor_role}</span>}</span>
                  <span className="text-xs text-ink-400">{formatDateTime(event.created_at)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-6">
          {isAdmin ? (
            <BookingAdminActions
              bookingId={booking.id}
              status={booking.status}
              isDemo={booking.hostel_is_demo}
              refunds={refunds.map((refund) => ({ ...refund, amount_minor: String(refund.amount_minor) }))}
            />
          ) : (
            <section className={ui.card}>
              <h2 className={ui.h3}>Refunds</h2>
              <p className={`${ui.body} mt-1`}>Refunds are administrator actions.</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
