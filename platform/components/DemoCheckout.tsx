"use client";

import { useState } from "react";
import { ui } from "@/lib/ui";

export function DemoCheckout({ paymentId, available }: { paymentId: string; available: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"success" | "failed" | null>(null);

  async function settle(outcome: "success" | "failed") {
    setPending(outcome);
    setError(null);
    try {
      const response = await fetch("/api/payments/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, outcome }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The demo checkout could not be completed.");
        setPending(null);
        return;
      }
      window.location.href = payload.redirect;
    } catch {
      setError("Could not reach the server. Try again.");
      setPending(null);
    }
  }

  if (!available) {
    return <p className="text-sm text-ink-600">This demo checkout has ended. No payment was taken.</p>;
  }

  return (
    <div className="space-y-3">
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      <button type="button" className={`${ui.btn} w-full`} disabled={pending !== null} onClick={() => settle("success")}>
        {pending === "success" ? "Completing simulation…" : "Simulate successful checkout"}
      </button>
      <button
        type="button"
        className={`${ui.btnSecondary} w-full`}
        disabled={pending !== null}
        onClick={() => settle("failed")}
      >
        {pending === "failed" ? "Cancelling…" : "Cancel demo checkout"}
      </button>
      <p className="text-xs leading-relaxed text-ink-500">
        This only demonstrates the application flow. The transaction remains marked as a demo—not paid—and creates no
        receipt, real booking, refund, platform revenue or manager payout.
      </p>
    </div>
  );
}
