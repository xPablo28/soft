import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bookings" };

const FILTERS = [
  { value: "", label: "All" },
  { value: "pending_payment", label: "Pending payment" },
  { value: "confirmed", label: "Confirmed" },
  { value: "checked_in", label: "Checked in" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { status } = await searchParams;
  const active = FILTERS.some((filter) => filter.value === status && filter.value) ? status : "";

  const bookings = await query<{
    id: string; booking_ref: string; status: string; accommodation_start: string; accommodation_end: string;
    total_minor: string; manager_payout_minor: string; platform_commission_minor: string; settlement_id: string | null;
    student_name: string; student_ref: string | null; hostel_name: string; manager_name: string;
    category_name: string; room_number: string | null; created_at: string; payment_status: string | null; hostel_is_demo: boolean;
  }>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.manager_payout_minor::text, b.platform_commission_minor::text, b.settlement_id,
            su.full_name as student_name, sp.student_ref, h.name as hostel_name, mu.full_name as manager_name,
            rc.name as category_name, b.room_number, b.created_at, p.status as payment_status, h.is_demo as hostel_is_demo
       from bookings b
       join hostels h on h.id = b.hostel_id
       join users mu on mu.id = h.manager_id
       join users su on su.id = b.student_id
       join room_categories rc on rc.id = b.room_category_id
       left join student_profiles sp on sp.user_id = b.student_id
       left join payments p on p.id = b.payment_id
      where ($1::text = '' or b.status = $1::text)
      order by b.created_at desc limit 200`,
    [active],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Instant booking"
        title="Instant bookings"
        description="Real bookings require server-verified payment. Clearly labelled demo records are simulated, marked not paid and excluded from financial ledgers and payouts."
      />
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link key={filter.value || "all"} href={filter.value ? `/admin/bookings?status=${filter.value}` : "/admin/bookings"} className={`${ui.btnSmall} ${active === filter.value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {filter.label}
          </Link>
        ))}
      </div>
      {bookings.length === 0 ? (
        <EmptyState title="No bookings" description="Nothing matches this filter." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Booking</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Hostel / manager</th>
                <th className={ui.th}>Room</th>
                <th className={ui.th}>Stay</th>
                <th className={ui.th}>Amount</th>
                {isAdmin && <th className={ui.th}>Payout / commission</th>}
                <th className={ui.th}>Payment</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{booking.booking_ref}</span></td>
                  <td className={ui.td}>{booking.student_name}<span className="block font-mono text-[11px] text-ink-500">{booking.student_ref ?? ""}</span></td>
                  <td className={ui.td}>
                    {booking.hostel_name}
                    {booking.hostel_is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                    <span className="block text-[11px] text-ink-500">{booking.manager_name}</span>
                  </td>
                  <td className={ui.td}>{booking.category_name}<span className="block text-[11px] text-ink-500">room {booking.room_number ?? "—"}</span></td>
                  <td className={ui.td}>{formatDate(booking.accommodation_start)}<span className="block text-[11px] text-ink-500">to {formatDate(booking.accommodation_end)}</span></td>
                  <td className={ui.td}>
                    {formatMoney(Number(booking.total_minor))}
                    {booking.hostel_is_demo && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                  </td>
                  {isAdmin && (
                    <td className={ui.td}>
                      {booking.hostel_is_demo ? (
                        <span className="text-ink-500">No payout or commission</span>
                      ) : (
                        <>
                          {formatMoney(Number(booking.manager_payout_minor))}
                          <span className="block text-[11px] text-ink-500">commission {formatMoney(Number(booking.platform_commission_minor))}</span>
                          {booking.settlement_id ? <span className="block text-[11px] text-flame-700">settled</span> : <span className="block text-[11px] text-ink-400">unsettled</span>}
                        </>
                      )}
                    </td>
                  )}
                  <td className={ui.td}>{booking.hostel_is_demo ? "Demo — not paid" : booking.payment_status ?? "—"}</td>
                  <td className={ui.td}><Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status] ?? booking.status} /></td>
                  <td className={ui.td}><Link href={`/admin/bookings/${booking.id}`} className={ui.btnSmall}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isAdmin && <p className="text-xs text-ink-500">Payout and commission are hidden from support accounts.</p>}
    </div>
  );
}
