import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { CheckInPanel } from "@/components/CheckInPanel";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking" };

export default async function ManagerBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["manager"]);
  const { id } = await params;
  const booking = await queryOne<{
    id: string; booking_ref: string; status: string; accommodation_start: string; accommodation_end: string;
    total_minor: string; management_payout: string; commission_minor: string; room_number: string;
    check_in_code: string | null; created_at: string; confirmed_at: string | null; student_notes: string | null;
    hostel_name: string; category_name: string; occupancy: number; student_name: string; student_ref: string | null;
    payment_ref: string | null; payment_status: string | null; payment_channel: string | null; hostel_is_demo: boolean;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.manager_payout_minor::text as management_payout, b.platform_commission_minor::text as commission_minor,
            b.room_number, b.check_in_code, b.created_at, b.confirmed_at, b.student_notes,
            h.name as hostel_name, h.is_demo as hostel_is_demo, rc.name as category_name, rc.occupancy,
            u.full_name as student_name, sp.student_ref,
            p.transaction_ref as payment_ref, p.status as payment_status, p.channel as payment_channel
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       join users u on u.id = b.student_id
       left join student_profiles sp on sp.user_id = b.student_id
       left join payments p on p.id = b.payment_id
      where b.id = $1 and h.manager_id = $2`,
    [id, user.id],
  );
  if (!booking) notFound();

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/manager", label: "Dashboard" }, { href: "/manager/bookings", label: "Bookings" }, { label: booking.booking_ref }]} />
      <PageHeader
        eyebrow={booking.booking_ref}
        title={`${booking.hostel_name} · ${booking.category_name}`}
        description={`Booked ${formatDateTime(booking.created_at)}`}
        actions={<Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status]} />}
      />
      {booking.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NO PAYMENT OR PAYOUT.</strong> This booking was simulated for a presentation; it does not reserve real accommodation.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className={ui.card}>
          <h2 className={ui.h2}>Booking</h2>
          <div className="mt-3">
            <DefinitionList
              items={[
                { label: "Student", value: `${booking.student_name} (${booking.student_ref ?? "—"})` },
                { label: "Room", value: booking.room_number ?? "—" },
                { label: "Sleeps", value: String(booking.occupancy) },
                { label: "Accommodation period", value: `${formatDate(booking.accommodation_start)} – ${formatDate(booking.accommodation_end)}` },
                { label: booking.hostel_is_demo ? "Illustrative price — not paid" : "Student paid", value: formatMoney(Number(booking.total_minor)) },
                { label: booking.hostel_is_demo ? "Demo commission" : "Platform commission", value: formatMoney(Number(booking.commission_minor)) },
                { label: booking.hostel_is_demo ? "Manager payout — none" : "Payable to you", value: <span className="font-semibold">{formatMoney(Number(booking.management_payout))}</span> },
                { label: "Payment", value: booking.payment_ref ? `${booking.payment_ref} · ${booking.payment_status} · ${booking.payment_channel ?? "—"}` : "—" },
                { label: "Check-in code", value: <span className="font-mono">{booking.check_in_code ?? "—"}</span> },
                { label: "Student notes", value: booking.student_notes ?? "—" },
              ]}
            />
          </div>
        </section>
        <aside className="space-y-6">
          {!booking.hostel_is_demo && ["confirmed", "checked_in", "completed"].includes(booking.status) && (
            <CheckInPanel bookingId={booking.id} status={booking.status} />
          )}
          <section className={ui.card}>
            <h2 className={ui.h3}>Contact</h2>
            <p className={`${ui.body} mt-1.5`}>
              The student&apos;s phone number is withheld by default. Coordinate arrival through platform messaging, or
              ask support to reach the student.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
