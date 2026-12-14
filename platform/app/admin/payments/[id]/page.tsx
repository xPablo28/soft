import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { queryOne, query } from "@/lib/db";
import { Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { PaymentRefundPanel } from "@/components/PaymentRefundPanel";
import { formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transaction" };

export default async function AdminPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const payment = await queryOne<{
    id: string; transaction_ref: string; provider: string; provider_reference: string | null; purpose: string;
    status: string; amount_minor: string; channel: string | null; paid_at: string | null; created_at: string;
    verified_at: string | null; failure_reason: string | null; student_name: string; student_email: string;
    reservation_id: string | null; booking_id: string | null; reservation_ref: string | null; booking_ref: string | null;
  }>(
    `select p.id, p.transaction_ref, p.provider, p.provider_reference, p.purpose, p.status, p.amount_minor::text,
            p.channel, p.paid_at, p.created_at, p.verified_at, p.failure_reason,
            u.full_name as student_name, u.email as student_email,
            p.reservation_id, p.booking_id, r.reservation_ref, b.booking_ref
       from payments p
       join users u on u.id = p.student_id
       left join reservations r on r.id = p.reservation_id
       left join bookings b on b.id = p.booking_id
      where p.id = $1`,
    [id],
  );
  if (!payment) notFound();

  const [alreadyRefunded, events] = await Promise.all([
    query<{ total: string }>(
      "select coalesce(sum(amount_minor),0)::text as total from refunds where payment_id = $1 and status in ('requested','approved','processing','completed')",
      [payment.id],
    ),
    query<{ id: string; event_type: string; signature_valid: boolean; processed: boolean; created_at: string }>(
      "select id, event_type, signature_valid, processed, created_at from payment_events where payment_id = $1 order by created_at desc limit 20",
      [payment.id],
    ),
  ]);

  const refunded = Number(alreadyRefunded[0]?.total ?? 0);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/payments", label: "Payments" }, { label: payment.transaction_ref }]} />
      <PageHeader
        eyebrow={payment.transaction_ref}
        title={formatMoney(Number(payment.amount_minor))}
        description={`${payment.purpose} · ${payment.provider}${payment.channel ? ` · ${payment.channel}` : ""}`}
        actions={null}
      />
      {payment.provider === "demo" && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm text-amber-ink">
          <strong>DEMO CHECKOUT — NOT PAID.</strong> This amount is illustrative. No funds moved; no refund or payout exists.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Transaction</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Status", value: payment.status },
                  { label: "Student", value: `${payment.student_name} · ${payment.student_email}` },
                  { label: "Provider reference", value: <span className="font-mono text-xs">{payment.provider_reference ?? "—"}</span> },
                  { label: "Created", value: formatDateTime(payment.created_at) },
                  { label: "Verified", value: payment.verified_at ? formatDateTime(payment.verified_at) : "Not verified" },
                  { label: "Paid", value: payment.paid_at ? formatDateTime(payment.paid_at) : "Not paid" },
                  { label: "Failure reason", value: payment.failure_reason ?? "—" },
                  { label: "Reservation", value: payment.reservation_ref ?? "—" },
                  { label: "Booking", value: payment.booking_ref ?? "—" },
                  { label: "Already refunded", value: formatMoney(refunded) },
                ]}
              />
            </div>
          </section>
          <section className={ui.card}>
            <h2 className={ui.h2}>Provider events</h2>
            {events.length === 0 ? <p className="mt-2 text-sm text-ink-500">No provider events recorded.</p> : (
              <table className={`${ui.table} mt-2`}>
                <thead>
                  <tr><th className={ui.th}>Event</th><th className={ui.th}>Signature</th><th className={ui.th}>Processed</th><th className={ui.th}>When</th></tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <td className={ui.td}>{event.event_type}</td>
                      <td className={ui.td}>{event.signature_valid ? "valid" : "invalid"}</td>
                      <td className={ui.td}>{event.processed ? "yes" : "no"}</td>
                      <td className={ui.td}>{formatDateTime(event.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
        <aside>
          <PaymentRefundPanel
            paymentId={payment.id}
            status={payment.status}
            provider={payment.provider}
            amountMinor={Number(payment.amount_minor)}
            refundableMinor={Number(payment.amount_minor) - refunded}
          />
        </aside>
      </div>
    </div>
  );
}
