import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { financeByCategory, recentPayments, refunds } from "@/lib/admin";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { formatDate, formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance" };

export default async function AdminFinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; status?: string }> }) {
  await requireAdmin();
  const { from, to, status } = await searchParams;
  const iso = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined);

  const [categories, payments, refundList] = await Promise.all([
    financeByCategory(iso(from), iso(to)),
    recentPayments(100, iso(status) ? undefined : status),
    refunds(30),
  ]);

  const totalCredits = categories.reduce((sum, category) => sum + Number(category.credit), 0);
  const totalDebits = categories.reduce((sum, category) => sum + Number(category.debit), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Revenue, fees and refunds"
        description="Every figure is a sum of ledger entries written when a payment was verified or a refund completed. Payment processing fees are the assumed provider fee and must be reconciled against Paystack statements."
      />

      <form className="flex flex-wrap items-end gap-2" action="/admin/finance">
        <div>
          <label htmlFor="from" className="label">From</label>
          <input id="from" type="date" name="from" defaultValue={iso(from) ?? ""} className={ui.input} />
        </div>
        <div>
          <label htmlFor="to" className="label">To</label>
          <input id="to" type="date" name="to" defaultValue={iso(to) ?? ""} className={ui.input} />
        </div>
        <button type="submit" className={ui.btn}>Apply</button>
        <p className="text-xs text-ink-500">Empty range means all time.</p>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Total credits</p><p className="mt-1 text-xl font-semibold">{formatMoney(totalCredits)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Total debits (refunds)</p><p className="mt-1 text-xl font-semibold">{formatMoney(totalDebits)}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Net</p><p className="mt-1 text-xl font-semibold">{formatMoney(totalCredits - totalDebits)}</p></div>
      </div>

      <section className={ui.card}>
        <h2 className={ui.h2}>Categories</h2>
        {categories.length === 0 ? (
          <EmptyState title="No ledger entries in this range" description="Entries appear when payments are verified and refunds are completed." />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={ui.th}>Category</th>
                  <th className={ui.th}>Credits</th>
                  <th className={ui.th}>Debits</th>
                  <th className={ui.th}>Net</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.category}>
                    <td className={ui.td}>{category.label}<span className="block font-mono text-[10px] text-ink-400">{category.category}</span></td>
                    <td className={ui.td}>{formatMoney(Number(category.credit))}</td>
                    <td className={ui.td}>{formatMoney(Number(category.debit))}</td>
                    <td className={ui.td}>{formatMoney(Number(category.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={ui.card}>
        <h2 className={ui.h2}>Transactions</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {["", "paid", "failed", "abandoned", "refunded"].map((value) => (
            <Link key={value || "all"} href={`/admin/finance${value ? `?status=${value}` : ""}`} className={`${ui.btnSmall} ${(status ?? "") === value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
              {value === "" ? "All" : value}
            </Link>
          ))}
          <span className="text-xs text-ink-500 self-center">Filter links apply to all time.</span>
        </div>
        {payments.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">No transactions.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={ui.th}>Reference</th>
                  <th className={ui.th}>Student</th>
                  <th className={ui.th}>Purpose</th>
                  <th className={ui.th}>Amount</th>
                  <th className={ui.th}>Provider</th>
                  <th className={ui.th}>Status</th>
                  <th className={ui.th}>Paid</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className={ui.td}>
                      <span className="font-mono text-xs">{payment.transaction_ref}</span>
                      {payment.provider_reference && <span className="block font-mono text-[10px] text-ink-400">{payment.provider_reference}</span>}
                    </td>
                    <td className={ui.td}>{payment.student_name}<span className="block font-mono text-[11px] text-ink-500">{payment.student_ref ?? ""}</span></td>
                    <td className={ui.td}>{payment.purpose}</td>
                    <td className={ui.td}>
                      {formatMoney(Number(payment.amount_minor))}
                      {payment.provider === "demo" && <span className="block text-[11px] text-amber-ink">Illustrative — not paid</span>}
                    </td>
                    <td className={ui.td}>{payment.provider}{payment.channel ? <span className="block text-[11px] text-ink-500">{payment.channel}</span> : null}</td>
                    <td className={ui.td}>{payment.status}{payment.failure_reason && <span className="block text-[11px] text-danger-ink">{payment.failure_reason}</span>}</td>
                    <td className={ui.td}>{payment.paid_at ? formatDateTime(payment.paid_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={ui.card}>
        <h2 className={ui.h2}>Refunds</h2>
        {refundList.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">No refunds recorded.</p>
        ) : (
          <table className={`${ui.table} mt-2`}>
            <thead>
              <tr>
                <th className={ui.th}>Refund</th>
                <th className={ui.th}>Payment</th>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Amount</th>
                <th className={ui.th}>Status</th>
                <th className={ui.th}>Requested</th>
              </tr>
            </thead>
            <tbody>
              {refundList.map((refund) => (
                <tr key={refund.id}>
                  <td className={ui.td}><span className="font-mono text-xs">{refund.refund_ref}</span></td>
                  <td className={ui.td}><span className="font-mono text-xs">{refund.payment_ref}</span></td>
                  <td className={ui.td}>{refund.student_name}</td>
                  <td className={ui.td}>{formatMoney(Number(refund.amount_minor))}</td>
                  <td className={ui.td}>{refund.status}</td>
                  <td className={ui.td}>{formatDate(refund.requested_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
