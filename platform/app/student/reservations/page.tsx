import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "My reservations" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

export default async function ReservationsPage() {
  const user = await requireUser(["student"]);
  const reservations = await query<{
    id: string;
    reservation_ref: string;
    status: string;
    package_code: string;
    amount_minor: string;
    start_date: string;
    expiry_date: string;
    manager_confirmation: string;
    hostel_name: string;
    hostel_area: string;
    campus_name: string | null;
    extension_count: number;
    hostel_is_demo: boolean;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.amount_minor::text,
            r.start_date::text, r.expiry_date::text, r.manager_confirmation, r.extension_count,
            h.name as hostel_name, h.area as hostel_area, h.is_demo as hostel_is_demo, c.name as campus_name
       from reservations r
       join hostels h on h.id = r.hostel_id
       left join campuses c on c.id = h.campus_id
      where r.student_id = $1
      order by r.created_at desc`,
    [user.id],
  );

  const active = reservations.filter((item) => !["cancelled", "expired", "refunded"].includes(item.status));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reservations"
        title="My reservations"
        description="Real reservations hold a room only after verified payment and manager allocation. Presentation demos are simulations with no payment or real accommodation."
        actions={
          <Link href="/reserve" className={ui.btn}>
            New reservation
          </Link>
        }
      />

      {reservations.length === 0 ? (
        <EmptyState
          title="No reservations yet"
          description="If you are waiting for admission, you can reserve a room near your preferred university now. One week is GH₵100, two weeks GH₵150, one month GH₵280."
          action={{ href: "/reserve", label: "Reserve a room" }}
        />
      ) : (
        <>
          <p className="text-sm text-ink-600">
            {active.length} active · {reservations.length - active.length} closed
          </p>
          <div className="overflow-x-auto border border-line bg-surface">
            <table className={ui.table}>
              <thead className="bg-paper">
                <tr>
                  <th className={ui.th}>Reference</th>
                  <th className={ui.th}>Hostel</th>
                  <th className={ui.th}>Package</th>
                  <th className={ui.th}>Amount / fee</th>
                  <th className={ui.th}>Start</th>
                  <th className={ui.th}>Expiry</th>
                  <th className={ui.th}>Status</th>
                  <th className={ui.th}></th>
                </tr>
              </thead>
              <tbody>
                {reservations.map((reservation) => (
                  <tr key={reservation.id}>
                    <td className={ui.td}>
                      <span className="font-mono text-xs">{reservation.reservation_ref}</span>
                    </td>
                    <td className={ui.td}>
                      <span className="font-medium text-ink-950">{reservation.hostel_name}</span>
                      {reservation.hostel_is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                      <span className="block text-xs text-ink-500">
                        {reservation.hostel_area}
                        {reservation.campus_name ? ` · ${reservation.campus_name}` : ""}
                      </span>
                    </td>
                    <td className={ui.td}>
                      {PACKAGE_LABELS[reservation.package_code] ?? reservation.package_code}
                      {reservation.extension_count > 0 && (
                        <span className="block text-[11px] text-ink-500">extended ×{reservation.extension_count}</span>
                      )}
                    </td>
                    <td className={ui.td}>
                      {formatMoney(Number(reservation.amount_minor))}
                      {reservation.hostel_is_demo && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                    </td>
                    <td className={ui.td}>{formatDate(reservation.start_date)}</td>
                    <td className={ui.td}>{formatDate(reservation.expiry_date)}</td>
                    <td className={ui.td}>
                      <Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status]} />
                    </td>
                    <td className={ui.td}>
                      <Link href={`/student/reservations/${reservation.id}`} className={ui.btnSmall}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
