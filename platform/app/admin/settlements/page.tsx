import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { SettlementRunner } from "@/components/SettlementRunner";
import { paySettlementAction } from "./actions";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { settlementPreview } from "@/lib/settlement-run";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settlements" };

const STATUS_LABELS: Record<string, string> = { draft: "Preparing", approved: "Approved", paid: "Paid", void: "Void" };

export default async function AdminSettlementsPage() {
  await requireAdmin();

  const managers = await query<{ id: string; full_name: string; email: string; payable: string; compensation: string }>(
    `select u.id, u.full_name, u.email,
            coalesce((select sum(b.manager_payout_minor) from bookings b
                       join hostels h on h.id = b.hostel_id
                      where h.manager_id = u.id and h.is_demo = false
                         and b.status in ('checked_in','completed')
                         and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))
                         and b.settlement_id is null),0)::text as payable,
            coalesce((select sum(mc.amount_minor) from manager_compensations mc
                       join hostels h on h.id = mc.hostel_id
                       join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
                       where mc.manager_id = u.id and h.is_demo = false and mc.status in ('eligible','approved')),0)::text as compensation
       from users u where u.role = 'manager' and u.status = 'active' order by u.full_name`,
  );
  const withMoney = await Promise.all(
    managers
      .filter((manager) => Number(manager.payable) > 0 || Number(manager.compensation) > 0)
      .map(async (manager) => ({ manager, preview: await settlementPreview(manager.id) })),
  );

  const settlements = await query<{
    id: string; settlement_ref: string; manager_name: string; manager_email: string; period_start: string;
    period_end: string; gross_minor: string; commission_minor: string; net_minor: string; status: string;
    payment_reference: string | null; paid_at: string | null; created_at: string;
  }>(
    `select s.id, s.settlement_ref, u.full_name as manager_name, u.email as manager_email, s.period_start::text,
            s.period_end::text, s.gross_minor::text, s.commission_minor::text, s.net_minor::text, s.status,
            s.payment_reference, s.paid_at, s.created_at
       from hostel_settlements s join users u on u.id = s.manager_id
      where not exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.settlement_id = s.id and h.is_demo)
        and not exists (select 1 from manager_compensations mc join hostels h on h.id = mc.hostel_id where mc.settlement_id = s.id and h.is_demo)
      order by s.created_at desc limit 100`,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Hostel settlements"
        description="Settle accommodation owed to managers and eligible one-month reservation compensation. Amounts are taken from the bookings and compensation records, never typed in."
      />

      <section className={ui.card}>
        <h2 className={ui.h2}>Managers with a balance</h2>
        {withMoney.length === 0 ? (
          <EmptyState
            title="Nothing to settle"
            description="Manager balances appear when a paid booking has started or a one-month reservation has been confirmed."
          />
        ) : (
          <div className="mt-3 space-y-3">
            {withMoney.map(({ manager, preview }) => preview && (
              <div key={manager.id} className="border border-line p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink-950">{manager.full_name}</p>
                    <p className="text-xs text-ink-500">{manager.email}</p>
                  </div>
                  <p className="text-sm">
                    <span className="font-semibold">{formatMoney(preview.totalMinor)}</span>
                    <span className="text-xs text-ink-500"> total</span>
                  </p>
                </div>
                <p className="mt-1 text-xs text-ink-600">
                  {preview.bookingCount} booking(s): {formatMoney(preview.netAccommodationMinor)} net of{" "}
                  {formatMoney(preview.commissionMinor)} commission ·{" "}
                  {preview.compensationCount} compensation: {formatMoney(preview.compensationMinor)}
                </p>
                <div className="mt-2">
                  <SettlementRunner managerId={manager.id} managerName={manager.full_name} totalMinor={preview.totalMinor} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={ui.card}>
        <h2 className={ui.h2}>Settlement history</h2>
        {settlements.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">No settlements created yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={ui.th}>Settlement</th>
                  <th className={ui.th}>Manager</th>
                  <th className={ui.th}>Period</th>
                  <th className={ui.th}>Gross</th>
                  <th className={ui.th}>Commission</th>
                  <th className={ui.th}>Net paid</th>
                  <th className={ui.th}>Status</th>
                  <th className={ui.th}>Reference</th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((settlement) => (
                  <tr key={settlement.id}>
                    <td className={ui.td}><span className="font-mono text-xs">{settlement.settlement_ref}</span></td>
                    <td className={ui.td}>{settlement.manager_name}<span className="block text-[11px] text-ink-500">{settlement.manager_email}</span></td>
                    <td className={ui.td}>{formatDate(settlement.period_start)} – {formatDate(settlement.period_end)}</td>
                    <td className={ui.td}>{formatMoney(Number(settlement.gross_minor))}</td>
                    <td className={ui.td}>{formatMoney(Number(settlement.commission_minor))}</td>
                    <td className={ui.td}>{formatMoney(Number(settlement.net_minor))}</td>
                    <td className={ui.td}>
                      <Badge status={settlement.status} label={STATUS_LABELS[settlement.status] ?? settlement.status} />
                      {settlement.paid_at && <span className="mt-1 block text-[11px] text-ink-500">{formatDate(settlement.paid_at)}</span>}
                    </td>
                    <td className={ui.td}>
                      {settlement.status === "approved" ? (
                        <form action={paySettlementAction}>
                          <input type="hidden" name="settlement_id" value={settlement.id} />
                          <input name="reference" placeholder="Payment reference" className="field h-8 text-xs" required />
                          <button type="submit" className={`${ui.btnSmall} mt-1`}>Mark paid</button>
                        </form>
                      ) : (
                        <span className="font-mono text-xs">{settlement.payment_reference ?? "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
