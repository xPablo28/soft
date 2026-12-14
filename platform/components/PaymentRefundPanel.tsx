"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export function PaymentRefundPanel({
  paymentId,
  status,
  provider,
  amountMinor,
  refundableMinor,
}: {
  paymentId: string;
  status: string;
  provider: string;
  amountMinor: number;
  refundableMinor: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState((refundableMinor / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (provider === "demo" || status !== "paid" || refundableMinor <= 0) {
    return (
      <section className={ui.card}>
        <h2 className={ui.h3}>{provider === "demo" ? "Demo checkout" : "Refund"}</h2>
        <p className={`${ui.body} mt-1`}>
          {provider === "demo"
            ? "This was a presentation-only simulation. No money moved, so there is nothing to refund."
            : status !== "paid"
              ? "A refund is only possible for a paid transaction."
              : "This transaction has been fully refunded."}
        </p>
      </section>
    );
  }

  async function refund() {
    if (reason.trim().length < 10) {
      setError("Record the reason for the refund.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, reason: reason.trim(), payment_id: paymentId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The refund could not be processed.");
        setPending(false);
        return;
      }
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h3}>Refund</h2>
      <p className={`${ui.body} mt-1`}>
        Paid {formatMoney(amountMinor)}; refundable {formatMoney(refundableMinor)}. The refund is sent to the payment
        provider immediately and only marked complete if the provider accepts it.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <div className="mt-3">
        <label htmlFor="amount" className="label">Amount (GH₵)</label>
        <input id="amount" className={ui.input} value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
      </div>
      <div className="mt-3">
        <label htmlFor="reason" className="label">Reason</label>
        <textarea id="reason" className={ui.textarea} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={600} />
      </div>
      <button type="button" className={`${ui.btnDanger} mt-3 w-full`} onClick={refund} disabled={pending}>
        {pending ? "Processing…" : "Process refund"}
      </button>
    </section>
  );
}
