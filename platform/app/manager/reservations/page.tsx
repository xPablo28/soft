import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservations" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

export default async function ManagerReservationsPage() {
  const user = await requireUser(["manager"]);
  const reservations = await query<{
    id: string; reservation_ref: string; status: string; manager_confirmation: string; package_code: string;
    start_date: string; expiry_date: string; amount_minor: string; compensation_minor: string;
    hostel_name: string; category_name: string; student_ref: string | null;
  }>(
    `select r.id, r.reservation_ref, r.status, r.manager_confirmation, r.package_code,
            r.start_date::text, r.expiry_date::text, r.amount_minor::text, r.manager_compensation_minor::text,
            h.name as hostel_name, rc.name as category_name, sp.student_ref
       from reservations r
       join hostels h on h.id = r.hostel_id
       join room_categories rc on rc.id = r.room_category_id
       left join student_profiles sp on sp.user_id = r.student_id
      where h.manager_id = $1
      order by (r.manager_confirmation = 'pending') desc, r.created_at desc`,
    [user.id],
  );

  const pending = reservations.filter((item) => item.manager_confirmation === "pending" && item.status === "awaiting_manager");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Advance reservation"
        title="Advance reservations"
        description="Confirm that a room has genuinely been allocated before a reservation is shown to the student as confirmed. Committed rooms cannot be sold to anyone else during the reservation period."
      />
      {pending.length > 0 && (
        <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-sm text-amber-ink">
          <span className="font-semibold">{pending.length} reservation{pending.length === 1 ? "" : "s"} awaiting your decision.</span>{" "}
          Students have paid. Decide as soon as possible; a pending reservation blocks a student from reserving again at this hostel.
        </div>
      )}
      {reservations.length === 0 ? (
        <EmptyState title="No reservations yet" description="Reservations appear once students pay to hold a room at one of your hostels." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Reference</th>
                <th className={ui.th}>Hostel / room</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Package</th>
                <th className={ui.th}>Period</th>
                <th className={ui.th}>Compensation</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((reservation) => (
                <tr key={reservation.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{reservation.reservation_ref}</span></td>
                  <td className={ui.td}>
                    <span className="font-medium text-ink-950">{reservation.hostel_name}</span>
                    <span className="block text-xs text-ink-500">{reservation.category_name}</span>
                  </td>
                  <td className={ui.td}><span className="font-mono text-xs">{reservation.student_ref ?? "—"}</span></td>
                  <td className={ui.td}>{PACKAGE_LABELS[reservation.package_code]}</td>
                  <td className={ui.td}>
                    {formatDate(reservation.start_date)}
                    <span className="block text-xs text-ink-500">to {formatDate(reservation.expiry_date)}</span>
                  </td>
                  <td className={ui.td}>
                    {Number(reservation.compensation_minor) > 0 ? formatMoney(Number(reservation.compensation_minor)) : "—"}
                  </td>
                  <td className={ui.td}>
                    <Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status]} />
                    {reservation.manager_confirmation === "pending" && (
                      <span className="mt-1 block text-[11px] font-medium text-amber-ink">Decision needed</span>
                    )}
                  </td>
                  <td className={ui.td}>
                    <Link href={`/manager/reservations/${reservation.id}`} className={ui.btnSmall}>
                      {reservation.manager_confirmation === "pending" ? "Decide" : "Open"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
