"use client";

import { useState } from "react";
import { ui } from "@/lib/ui";

export function SandboxCheckout({ paymentId, alreadyPaid }: { paymentId: string; alreadyPaid: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"success" | "failed" | null>(null);

  async function settle(outcome: "success" | "failed") {
    setPending(outcome);
    setError(null);
    try {
      const response = await fetch("/api/payments/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, outcome }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The test payment could not be completed.");
        setPending(null);
        return;
      }
      window.location.href = payload.redirect;
    } catch {
      setError("Could not reach the server.");
      setPending(null);
    }
  }

  if (alreadyPaid) {
    return (
      <p className="text-sm text-ink-600">
        This payment has already been completed.{" "}
        <a href={`/api/payments/verify?payment_id=${encodeURIComponent(paymentId)}`} className="text-flame-700 underline underline-offset-2">
          View status
        </a>
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div role="alert" className={ui.bannerError}>
          {error}
        </div>
      )}
      <button type="button" className={`${ui.btn} w-full`} disabled={pending !== null} onClick={() => settle("success")}>
        {pending === "success" ? "Confirming…" : "Pay successfully"}
      </button>
      <button
        type="button"
        className={`${ui.btnSecondary} w-full`}
        disabled={pending !== null}
        onClick={() => settle("failed")}
      >
        {pending === "failed" ? "Cancelling…" : "Simulate a failed payment"}
      </button>
      <p className="text-xs leading-relaxed text-ink-500">
        Choose “Pay successfully” to test the fulfilment path: the room is locked, the payment is recorded, the
        booking or reservation is confirmed or sent to the manager, and the ledger entries are written.
      </p>
    </div>
  );
}
