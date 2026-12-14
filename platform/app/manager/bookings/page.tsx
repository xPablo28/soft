import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bookings" };

export default async function ManagerBookingsPage() {
  const user = await requireUser(["manager"]);
  const bookings = await query<{
    id: string; booking_ref: string; status: string; accommodation_start: string; accommodation_end: string;
    total_minor: string; payout_minor: string; commission_minor: string; hostel_name: string; category_name: string;
    room_number: string | null; student_ref: string | null; hostel_is_demo: boolean;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.manager_payout_minor::text, b.platform_commission_minor::text,
            h.name as hostel_name, h.is_demo as hostel_is_demo, rc.name as category_name, b.room_number, sp.student_ref
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       left join student_profiles sp on sp.user_id = b.student_id
      where h.manager_id = $1 order by b.created_at desc`,
    [user.id],
  );

  const confirmed = bookings.filter((item) => !item.hostel_is_demo && ["confirmed", "checked_in", "completed"].includes(item.status));
  const demoBookings = bookings.filter((item) => item.hostel_is_demo);
  const payable = confirmed
    .filter((item) => item.status !== "completed")
    .reduce((sum, item) => sum + Number(item.payout_minor), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Instant bookings"
        title="Accommodation bookings"
        description="Real paid bookings show the amount payable after platform commission. Presentation demo bookings are shown for the simulated workflow only and create no payment or payout."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Confirmed bookings</p><p className="mt-1 text-xl font-semibold">{confirmed.length}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Accommodation value</p><p className="mt-1 text-xl font-semibold">{formatMoney(confirmed.reduce((sum, item) => sum + Number(item.total_minor), 0))}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Payable to you (unsettled)</p><p className="mt-1 text-xl font-semibold">{formatMoney(payable)}</p></div>
      </div>

      {bookings.length === 0 ? (
        <EmptyState title="No bookings yet" description="When a student pays for a room, the booking appears here with the room and the amount payable." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Booking</th>
                <th className={ui.th}>Hostel / room</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Period</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Payout</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{booking.booking_ref}</span></td>
                  <td className={ui.td}>
                    <span className="font-medium text-ink-950">{booking.hostel_name}</span>
                    {booking.hostel_is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                    <span className="block text-xs text-ink-500">{booking.category_name} · room {booking.room_number ?? "—"}</span>
                  </td>
                  <td className={ui.td}><span className="font-mono text-xs">{booking.student_ref ?? "—"}</span></td>
                  <td className={ui.td}>{formatDate(booking.accommodation_start)} – {formatDate(booking.accommodation_end)}</td>
                  <td className={ui.td}>
                    {formatMoney(Number(booking.total_minor))}
                    {booking.hostel_is_demo && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                  </td>
                  <td className={ui.td}>
                    {booking.hostel_is_demo ? "No payout" : formatMoney(Number(booking.payout_minor))}
                  </td>
                  <td className={ui.td}><Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status]} /></td>
                  <td className={ui.td}><Link href={`/manager/bookings/${booking.id}`} className={ui.btnSmall}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
