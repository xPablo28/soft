"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export function BookingAdminActions({
  bookingId,
  status,
  isDemo = false,
  refunds,
}: {
  bookingId: string;
  status: string;
  isDemo?: boolean;
  refunds: { id: string; refund_ref: string; amount_minor: string; status: string; created_at: string }[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const openRefund = refunds.find((refund) => ["requested", "approved", "processing"].includes(refund.status));

  if (isDemo) {
    return (
      <section className={ui.card}>
        <h2 className={ui.h3}>Demo record</h2>
        <p className={`${ui.body} mt-1`}>This booking was simulated for presentation only. No payment was collected, so there is nothing to refund.</p>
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
        body: JSON.stringify({ booking_id: bookingId, amount: amount || undefined, reason: reason.trim() }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not process the refund.");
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
      <h2 className={ui.h3}>Refunds</h2>
      <p className={`${ui.body} mt-1`}>
        A refund is sent to the provider immediately. The booking moves to refunded only when the full amount is
        returned.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      {refunds.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {refunds.map((refund) => (
            <li key={refund.id} className="flex items-center justify-between gap-2 border border-line px-2 py-1.5">
              <span className="font-mono text-[11px]">{refund.refund_ref}</span>
              <span>{formatMoney(Number(refund.amount_minor))}</span>
              <span className="text-xs text-ink-600">{refund.status}</span>
            </li>
          ))}
        </ul>
      )}
      {["confirmed", "checked_in", "completed", "cancelled", "refunded"].includes(status) && !openRefund ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div>
            <label htmlFor="amount" className="label">Amount (GH₵)</label>
            <input id="amount" className={ui.input} value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="Full amount if left empty" />
          </div>
          <div>
            <label htmlFor="reason" className="label">Reason</label>
            <textarea id="reason" className={ui.textarea} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={600} />
          </div>
          <button type="button" className={ui.btnDanger} onClick={refund} disabled={pending}>
            {pending ? "Processing…" : "Record refund"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-500">
          {openRefund ? "A refund is already open for this booking." : "No refund is possible at this status."}
        </p>
      )}
    </section>
  );
}
