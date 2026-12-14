import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { PAYMENT_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

export default async function TransactionsPage() {
  const user = await requireUser(["student"]);
  const payments = await query<{
    id: string;
    transaction_ref: string;
    purpose: string;
    provider: string;
    amount_minor: string;
    status: string;
    channel: string | null;
    paid_at: string | null;
    created_at: string;
    booking_id: string | null;
    reservation_id: string | null;
    booking_ref: string | null;
    reservation_ref: string | null;
    hostel_name: string | null;
  }>(
    `select p.id, p.transaction_ref, p.purpose, p.provider, p.amount_minor::text, p.status, p.channel, p.paid_at, p.created_at,
            p.booking_id, p.reservation_id,
            b.booking_ref, r.reservation_ref, h.name as hostel_name
       from payments p
       left join bookings b on b.id = p.booking_id
       left join reservations r on r.id = p.reservation_id
       left join hostels h on h.id = coalesce(b.hostel_id, r.hostel_id)
      where p.student_id = $1
      order by p.created_at desc`,
    [user.id],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Payments"
        title="Transaction history"
        description="Every payment you have started, with its transaction reference and status. Demo amounts are illustrative only and are never money paid."
      />

      {payments.length === 0 ? (
        <EmptyState
          title="No transactions"
          description="Payments for reservations and accommodation bookings appear here with a reference you can quote to support."
          action={{ href: "/hostels", label: "Browse hostels" }}
        />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Transaction</th>
                <th className={ui.th}>Date</th>
                <th className={ui.th}>Description</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Method</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className={ui.td}>
                    <span className="font-mono text-xs">{payment.transaction_ref}</span>
                  </td>
                  <td className={ui.td}>{formatDateTime(payment.paid_at ?? payment.created_at)}</td>
                  <td className={ui.td}>
                    {payment.purpose === "reservation" ? (
                      <Link href={`/student/reservations/${payment.reservation_id}`} className="text-flame-700 hover:underline">
                        Reservation {payment.reservation_ref} · {payment.hostel_name}
                      </Link>
                    ) : (
                      <Link href={`/student/bookings/${payment.booking_id}`} className="text-flame-700 hover:underline">
                        Booking {payment.booking_ref} · {payment.hostel_name}
                      </Link>
                    )}
                  </td>
                  <td className={ui.td}>
                    {formatMoney(Number(payment.amount_minor))}
                    {payment.provider === "demo" && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                  </td>
                  <td className={ui.td + " capitalize"}>{payment.provider === "demo" ? "Simulated demo" : payment.channel?.replace(/_/g, " ") ?? "—"}</td>
                  <td className={ui.td}>
                    <Badge
                      status={payment.status}
                      label={payment.provider === "demo" ? "Demo — not paid" : PAYMENT_STATUS_LABELS[payment.status]}
                    />
                  </td>
                  <td className={ui.td}>
                    {payment.status === "paid" && payment.booking_id && (
                      <a href={`/api/receipts/booking/${payment.booking_id}`} className={ui.btnSmall}>
                        Receipt
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs leading-relaxed text-ink-500">
        For a reservation receipt, open the reservation and use the payment reference shown there. Receipts show the
        amount you paid only, never how the platform and hostel share it.
      </p>
    </div>
  );
}
