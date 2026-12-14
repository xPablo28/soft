"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

type Refund = { id: string; refund_ref: string; amount_minor: string; status: string; created_at: string };

const REFUNDABLE = new Set(["awaiting_manager", "allocation_confirmed", "accommodation_ready", "active", "rejected", "disputed"]);

export function ReservationAdminActions({
  reservationId,
  status,
  isDemo = false,
  paymentId,
  amountMinor,
  refunds,
}: {
  reservationId: string;
  status: string;
  isDemo?: boolean;
  paymentId: string | null;
  amountMinor: number;
  refunds: Refund[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState((amountMinor / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const openRefund = refunds.find((refund) => ["requested", "approved", "processing"].includes(refund.status));

  if (isDemo) {
    return (
      <section className={ui.card}>
        <h2 className={ui.h3}>Demo record</h2>
        <p className={`${ui.body} mt-1`}>This reservation was simulated for presentation only. No fee was collected, so there is nothing to refund or compensate.</p>
      </section>
    );
  }

  async function refund() {
    if (reason.trim().length < 10) {
      setError("Record the reason for the refund; it is shown to the student and stored in the audit log.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/refunds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservation_id: reservationId,
          amount: amount,
          reason: reason.trim(),
          full_refund: Number(amount) >= amountMinor / 100,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not record the refund.");
        setPending(false);
        return;
      }
      setReason("");
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h3}>Finance actions</h2>
      <p className={`${ui.body} mt-1`}>
        A refund is recorded here, then processed through the payment provider. The student is notified when it is
        recorded and again when it completes. Refunds are never issued automatically.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}

      {refunds.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {refunds.map((refundItem) => (
            <li key={refundItem.id} className="flex items-center justify-between gap-2 border border-line px-2 py-1.5">
              <span className="font-mono text-[11px]">{refundItem.refund_ref}</span>
              <span>{formatMoney(Number(refundItem.amount_minor))}</span>
              <span className={`text-xs ${refundItem.status === "completed" ? "text-flame-700" : "text-amber-ink"}`}>{refundItem.status}</span>
            </li>
          ))}
        </ul>
      )}

      {REFUNDABLE.has(status) && paymentId && !openRefund ? (
        <div className="mt-4 space-y-2 border-t border-line pt-3">
          <div>
            <label htmlFor="refund-amount" className="label">Amount (GH₵)</label>
            <input id="refund-amount" className={ui.input} value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            <p className="hint">Paid: {formatMoney(amountMinor)}. A partial refund is allowed where part of the service was provided.</p>
          </div>
          <div>
            <label htmlFor="refund-reason" className="label">Reason</label>
            <textarea id="refund-reason" className={ui.textarea} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={600} placeholder="e.g. Hostel could not provide the reserved room" />
          </div>
          <button type="button" className={ui.btnDanger} onClick={refund} disabled={pending}>
            {pending ? "Recording…" : "Record refund"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-500">
          {openRefund
            ? "A refund is already open for this reservation."
            : paymentId
              ? "No refund can be recorded at this status."
              : "There is no payment on this reservation."}
        </p>
      )}
    </section>
  );
}
