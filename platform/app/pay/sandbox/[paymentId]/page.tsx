import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";
import { activeProvider } from "@/lib/payments";
import { SandboxCheckout } from "@/components/SandboxCheckout";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Test payment", robots: { index: false, follow: false } };

/**
 * Simulated provider checkout. Reachable only when PAYMENTS_SANDBOX=1 outside
 * production. It exists so booking and reservation flows can be tested end to
 * end without live Paystack keys; it is never available in production.
 */
export default async function SandboxPayPage({ params }: { params: Promise<{ paymentId: string }> }) {
  if (process.env.PAYMENTS_SANDBOX !== "1" || activeProvider() !== "sandbox") notFound();

  const { paymentId } = await params;
  const payment = await queryOne<{
    id: string;
    transaction_ref: string;
    amount_minor: string;
    status: string;
    purpose: string;
  }>("select id, transaction_ref, amount_minor::text, status, purpose from payments where id = $1", [paymentId]);
  if (!payment) notFound();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-xs leading-relaxed text-amber-ink">
        Test payment provider. This checkout is only shown in local testing. No money is charged and no real
        Paystack transaction is created.
      </div>
      <div className="mt-3 border border-line bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Simulated checkout</p>
        <h1 className="mt-1 text-xl font-semibold text-ink-950">{formatMoney(Number(payment.amount_minor))}</h1>
        <p className="mt-1 text-sm text-ink-600">
          {payment.purpose === "reservation" ? "Advance reservation" : "Accommodation booking"} ·{" "}
          <span className="font-mono text-xs">{payment.transaction_ref}</span>
        </p>
        <div className="mt-5">
          <SandboxCheckout paymentId={payment.id} alreadyPaid={payment.status === "paid"} />
        </div>
      </div>
    </div>
  );
}
