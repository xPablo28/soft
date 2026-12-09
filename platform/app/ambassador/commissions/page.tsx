import { requireUser } from "@/lib/auth";
import { ambassadorCommissions, ambassadorStats } from "@/lib/ambassadors";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "My commissions" };

const STATUS: Record<string, string> = { pending: "Pending approval", approved: "Approved", paid: "Paid", void: "Void" };

export default async function AmbassadorCommissionsPage() {
  const user = await requireUser(["ambassador"]);
  const [commissions, stats] = await Promise.all([ambassadorCommissions(user.id), ambassadorStats(user.id)]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commissions"
        title="Your earnings"
        description="Each commission relates to one completed, paid hostel stay by a student you referred. Cancelled or refunded stays do not earn."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Pending</p><p className="mt-1 text-lg font-semibold">{formatMoney(stats.pending_commission_minor)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Approved</p><p className="mt-1 text-lg font-semibold">{formatMoney(stats.approved_commission_minor)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Paid</p><p className="mt-1 text-lg font-semibold">{formatMoney(stats.paid_commission_minor)}</p></div>
      </div>
      {commissions.length === 0 ? (
        <EmptyState
          title="No commissions yet"
          description="A commission appears after a student you referred completes a paid stay. It is recorded automatically; you do not need to claim it."
        />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Reference</th>
                <th className={ui.th}>Booking</th>
                <th className={ui.th}>Hostel</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Recorded</th>
                <th className={ui.th}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {commissions.map((commission) => (
                <tr key={commission.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{commission.commission_ref}</span></td>
                  <td className={ui.td}><span className="font-mono text-xs">{commission.booking_ref}</span></td>
                  <td className={ui.td}>{commission.hostel_name}</td>
                  <td className={ui.td}>{formatMoney(Number(commission.amount_minor))}</td>
                  <td className={ui.td}><Badge status={commission.status} label={STATUS[commission.status] ?? commission.status} /></td>
                  <td className={ui.td}>{formatDate(commission.created_at)}</td>
                  <td className={ui.td}>{commission.paid_at ? formatDate(commission.paid_at) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
