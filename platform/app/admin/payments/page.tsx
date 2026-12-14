import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { recentPayments } from "@/lib/admin";
import { PageHeader, EmptyState } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments" };

const STATUSES = ["", "paid", "demo", "initialized", "failed", "abandoned", "refunded"];

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { status } = await searchParams;
  const active = STATUSES.includes(status ?? "") ? status : undefined;
  const payments = await recentPayments(150, active);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Payments"
        description="Every payment attempt with its provider reference. A payment only counts as paid after server-side verification or a signed webhook."
      />
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((value) => (
          <Link key={value || "all"} href={`/admin/payments${value ? `?status=${value}` : ""}`} className={`${ui.btnSmall} ${(active ?? "") === value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {value === "" ? "All" : value}
          </Link>
        ))}
      </div>
      {payments.length === 0 ? (
        <EmptyState title="No payments" description="Payments appear when students start checkout." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Transaction</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Purpose</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Provider / channel</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Created</th>
                <th className={ui.th}>Paid</th>
                {isAdmin && <th className={ui.th}></th>}
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{payment.transaction_ref}</span></td>
                  <td className={ui.td}>{payment.student_name}<span className="block font-mono text-[11px] text-ink-500">{payment.student_ref ?? ""}</span></td>
                  <td className={ui.td}>{payment.purpose}</td>
                  <td className={ui.td}>
                    {formatMoney(Number(payment.amount_minor))}
                    {payment.provider === "demo" && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                  </td>
                  <td className={ui.td}>{payment.provider}<span className="block font-mono text-[10px] text-ink-400">{payment.provider_reference ?? "—"}</span></td>
                  <td className={ui.td}>{payment.status}{payment.failure_reason && <span className="block text-[11px] text-danger-ink">{payment.failure_reason}</span>}</td>
                  <td className={ui.td}>{formatDateTime(payment.created_at)}</td>
                  <td className={ui.td}>{payment.paid_at ? formatDateTime(payment.paid_at) : "—"}</td>
                  {isAdmin && (
                    <td className={ui.td}>
                      {payment.status === "paid" && <Link href={`/admin/payments/${payment.id}`} className={ui.btnSmall}>Refund</Link>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
