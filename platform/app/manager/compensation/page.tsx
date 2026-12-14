import { requireUser } from "@/lib/auth";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { compensationsForManager, payableCompensation } from "@/lib/settlements";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compensation" };

const STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting confirmation",
  eligible: "Eligible",
  approved: "Approved for payment",
  paid: "Paid",
  void: "Void",
};

const EXPLAIN: Record<string, string> = {
  pending: "The reservation is paid but you have not confirmed the allocation yet.",
  eligible: "You confirmed the allocation. Payment follows once the reservation period is honoured.",
  approved: "Platform finance approved this for the next settlement run.",
  paid: "Paid to you. The settlement shows the payment reference.",
  void: "The reservation did not proceed, so no compensation is due.",
};

export default async function ManagerCompensationPage() {
  const user = await requireUser(["manager"]);
  const [items, payable] = await Promise.all([compensationsForManager(user.id), payableCompensation(user.id)]);
  const totalPaid = items.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.amount_minor), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="One-month reservations"
        title="Manager compensation"
        description="GH₵140 is payable for each one-month advance reservation after you confirm the allocation and the room is held for the full month. One-week and two-week reservations carry no compensation."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Eligible or approved</p><p className="mt-1 text-xl font-semibold">{formatMoney(payable)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Paid to date</p><p className="mt-1 text-xl font-semibold">{formatMoney(totalPaid)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Reservations tracked</p><p className="mt-1 text-xl font-semibold">{items.length}</p></div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No compensation yet"
          description="Compensation entries appear when a student pays for a one-month reservation at one of your hostels."
          action={{ href: "/manager/reservations", label: "See reservations" }}
        />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Reference</th>
                <th className={ui.th}>Reservation</th>
                <th className={ui.th}>Hostel</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Eligible</th>
                <th className={ui.th}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{item.compensation_ref}</span></td>
                  <td className={ui.td}><span className="font-mono text-xs">{item.reservation_ref}</span></td>
                  <td className={ui.td}>{item.hostel_name}</td>
                  <td className={ui.td}>{formatMoney(Number(item.amount_minor))}</td>
                  <td className={ui.td}>
                    <Badge status={item.status} label={STATUS_LABELS[item.status] ?? item.status} />
                    <span className="mt-1 block max-w-64 text-[11px] leading-snug text-ink-500">{EXPLAIN[item.status]}</span>
                  </td>
                  <td className={ui.td}>{item.eligible_at ? formatDate(item.eligible_at) : "—"}</td>
                  <td className={ui.td}>{item.paid_at ? formatDate(item.paid_at) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={`${ui.body} max-w-3xl`}>
        Compensation is separate from accommodation settlement. Instants bookings you can see under{" "}
        <a href="/manager/settlements" className="text-flame-700 underline underline-offset-2">settlements</a>, which
        shows the accommodation value, the platform commission and the net amount payable to you.
      </p>
    </div>
  );
}
