"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function CheckInPanel({ bookingId, status }: { bookingId: string; status: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const next = status === "confirmed" ? "checked_in" : status === "checked_in" ? "completed" : null;
  if (!next) {
    return (
      <section className={ui.card}>
        <h2 className={ui.h3}>Stay complete</h2>
        <p className={`${ui.body} mt-1.5`}>
          This stay is closed. The accommodation has been settled to you in the settlement cycle.
        </p>
      </section>
    );
  }

  async function update() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/manager/bookings/${bookingId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: next }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update the booking.");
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
      <h2 className={ui.h3}>{next === "checked_in" ? "Check the student in" : "Close the stay"}</h2>
      <p className={`${ui.body} mt-1.5`}>
        {next === "checked_in"
          ? "Confirm that the student has arrived and taken the room. Verify the check-in code shown on their receipt."
          : "Marking the stay complete confirms the accommodation was provided. This makes the booking eligible for the settlement and any ambassador commission."}
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <button type="button" className={`${ui.btn} mt-3 w-full`} onClick={update} disabled={pending}>
        {pending ? "Updating…" : next === "checked_in" ? "Confirm check-in" : "Mark stay complete"}
      </button>
    </section>
  );
}
