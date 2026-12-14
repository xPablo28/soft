import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { settlementsForManager, settlementTotals, unsettledBookings } from "@/lib/settlements";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settlements" };

const STATUS_LABELS: Record<string, string> = {
  draft: "Preparing",
  approved: "Approved",
  paid: "Paid",
  void: "Void",
};

export default async function ManagerSettlementsPage() {
  const user = await requireUser(["manager"]);
  const [settlements, totals, unsettled] = await Promise.all([
    settlementsForManager(user.id),
    settlementTotals(user.id),
    unsettledBookings(user.id),
  ]);
  const pendingNet = unsettled.reduce((sum, item) => sum + Number(item.net_minor), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accommodation"
        title="Settlements"
        description="Accommodation payments for confirmed bookings, less the platform commission. Platform finance prepares a settlement run, approves it and records the payment reference."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Gross booked</p><p className="mt-1 text-lg font-semibold">{formatMoney(totals.gross)}</p><p className="mt-0.5 text-[11px] text-ink-500">Checked in and completed stays</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Platform commission</p><p className="mt-1 text-lg font-semibold">{formatMoney(totals.commission)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Net to you</p><p className="mt-1 text-lg font-semibold">{formatMoney(totals.net)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Awaiting settlement</p><p className="mt-1 text-lg font-semibold">{formatMoney(pendingNet)}</p><p className="mt-0.5 text-[11px] text-ink-500">{unsettled.length} booking(s) in the next run</p></div>
      </div>

      {settlements.length === 0 ? (
        <EmptyState
          title="No settlements yet"
          description="A settlement appears once platform finance runs a payment cycle covering your checked-in bookings."
          action={{ href: "/manager/bookings", label: "See bookings" }}
        />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Settlement</th>
                <th className={ui.th}>Period</th>
                <th className={ui.th}>Bookings</th>
                <th className={ui.th}>Gross</th>
                <th className={ui.th}>Commission</th>
                <th className={ui.th}>Net paid</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Payment reference</th>
              </tr>
            </thead>
            <tbody>
              {settlements.map((settlement) => (
                <tr key={settlement.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{settlement.settlement_ref}</span></td>
                  <td className={ui.td}>{formatDate(settlement.period_start)} – {formatDate(settlement.period_end)}</td>
                  <td className={ui.td}>{settlement.booking_count}</td>
                  <td className={ui.td}>{formatMoney(Number(settlement.gross_minor))}</td>
                  <td className={ui.td}>{formatMoney(Number(settlement.commission_minor))}</td>
                  <td className={ui.td}>{formatMoney(Number(settlement.net_minor))}</td>
                  <td className={ui.td}><Badge status={settlement.status} label={STATUS_LABELS[settlement.status] ?? settlement.status} /></td>
                  <td className={ui.td}>
                    {settlement.payment_reference ? (
                      <span className="font-mono text-xs">{settlement.payment_reference}</span>
                    ) : (
                      <span className="text-xs text-ink-400">Not paid yet</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {unsettled.length > 0 && (
        <section className={ui.card}>
          <h2 className={ui.h3}>Bookings in the next settlement</h2>
          <p className={`${ui.body} mt-1`}>These stays have started or completed and are not yet in a settlement run.</p>
          <table className={`${ui.table} mt-3`}>
            <thead>
              <tr>
                <th className={ui.th}>Booking</th>
                <th className={ui.th}>Stay starts</th>
                <th className={ui.th}>Gross</th>
                <th className={ui.th}>Commission</th>
                <th className={ui.th}>Net</th>
              </tr>
            </thead>
            <tbody>
              {unsettled.map((booking) => (
                <tr key={booking.booking_id}>
                  <td className={ui.td}><Link href={`/manager/bookings/${booking.booking_id}`} className="font-mono text-xs text-flame-700 hover:underline">{booking.booking_ref}</Link></td>
                  <td className={ui.td}>{formatDate(booking.accommodation_start)}</td>
                  <td className={ui.td}>{formatMoney(Number(booking.gross_minor))}</td>
                  <td className={ui.td}>{formatMoney(Number(booking.commission_minor))}</td>
                  <td className={ui.td}>{formatMoney(Number(booking.net_minor))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
