import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservations" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

const FILTERS = [
  { value: "awaiting_manager", label: "Awaiting manager" },
  { value: "allocation_confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected: action needed" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "refunded", label: "Refunded" },
];

export default async function AdminReservationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { status } = await searchParams;
  const active = FILTERS.some((filter) => filter.value === status) ? status : undefined;

  const reservations = await query<{
    id: string; reservation_ref: string; status: string; package_code: string; start_date: string; expiry_date: string;
    amount_minor: string; manager_confirmation: string; compensation_status: string;
    manager_compensation_minor: string; hostel_name: string; hostel_is_demo: boolean; manager_name: string; student_name: string;
    student_ref: string | null; created_at: string; extension_count: number;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.start_date::text, r.expiry_date::text,
            r.amount_minor::text, r.manager_confirmation, r.compensation_status,
            r.manager_compensation_minor::text, h.name as hostel_name, h.is_demo as hostel_is_demo, mu.full_name as manager_name,
            su.full_name as student_name, sp.student_ref, r.created_at, r.extension_count
       from reservations r
       join hostels h on h.id = r.hostel_id
       join users mu on mu.id = h.manager_id
       join users su on su.id = r.student_id
       left join student_profiles sp on sp.user_id = r.student_id
      where ($1::text is null or r.status = $1::text)
      order by case when r.status in ('rejected') then 0 when r.status = 'awaiting_manager' then 1 else 2 end,
               r.created_at desc
      limit 200`,
    [active ?? null],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Advance reservation"
        title="Advance reservations"
        description="Reservations are managed by the hostel manager. Administrators step in when an allocation is rejected, a reservation is disputed, or an extension or refund decision is needed."
      />
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/reservations" className={`${ui.btnSmall} ${!active ? "border-ink-950 bg-ink-950 text-white" : ""}`}>All</Link>
        {FILTERS.map((filter) => (
          <Link key={filter.value} href={`/admin/reservations?status=${filter.value}`} className={`${ui.btnSmall} ${active === filter.value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {filter.label}
          </Link>
        ))}
      </div>

      {reservations.length === 0 ? (
        <EmptyState title="No reservations" description="Nothing matches this filter." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Reference</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Hostel / manager</th>
                <th className={ui.th}>Package</th>
                <th className={ui.th}>Period</th>
                <th className={ui.th}>Amount</th>
                {isAdmin && <th className={ui.th}>Compensation</th>}
                <th className={ui.th}>Manager</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((reservation) => (
                <tr key={reservation.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{reservation.reservation_ref}</span></td>
                  <td className={ui.td}>{reservation.student_name}<span className="block font-mono text-[11px] text-ink-500">{reservation.student_ref ?? ""}</span></td>
                  <td className={ui.td}>
                    {reservation.hostel_name}
                    {reservation.hostel_is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                    <span className="block text-[11px] text-ink-500">{reservation.manager_name}</span>
                  </td>
                  <td className={ui.td}>{PACKAGE_LABELS[reservation.package_code]}</td>
                  <td className={ui.td}>{formatDate(reservation.start_date)}<span className="block text-[11px] text-ink-500">to {formatDate(reservation.expiry_date)}</span></td>
                  <td className={ui.td}>
                    {formatMoney(Number(reservation.amount_minor))}
                    {reservation.hostel_is_demo && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                  </td>
                  {isAdmin && (
                    <td className={ui.td}>
                      {reservation.hostel_is_demo ? (
                        <span className="text-ink-500">None — demo</span>
                      ) : Number(reservation.manager_compensation_minor) > 0 ? (
                        <>
                          {formatMoney(Number(reservation.manager_compensation_minor))}
                          <span className="block text-[11px] text-ink-500">{reservation.compensation_status}</span>
                        </>
                      ) : "—"}
                    </td>
                  )}
                  <td className={ui.td}>
                    <Badge status={reservation.manager_confirmation} label={reservation.manager_confirmation} />
                  </td>
                  <td className={ui.td}>
                    <Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status] ?? reservation.status} />
                    {reservation.status === "rejected" && <span className="mt-1 block text-[11px] font-medium text-danger-ink">{reservation.hostel_is_demo ? "No refund needed — demo" : "Refund decision needed"}</span>}
                    {reservation.extension_count > 0 && <span className="mt-1 block text-[11px] text-ink-500">{reservation.extension_count} extension(s)</span>}
                  </td>
                  <td className={ui.td}><Link href={`/admin/reservations/${reservation.id}`} className={ui.btnSmall}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isAdmin && <p className="text-xs text-ink-500">Compensation and revenue split are restricted to administrators.</p>}
    </div>
  );
}
