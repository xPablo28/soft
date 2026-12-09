"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function AccountAction({
  userId,
  status,
  role,
}: {
  userId: string;
  status: string;
  role: "student" | "manager" | "ambassador";
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState("");

  async function setStatus(next: "active" | "suspended") {
    if (next === "suspended" && reason.trim().length < 10) {
      setError("Give a short reason. It is recorded in the audit log.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/students/${userId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: next === "suspended" ? "suspend" : "reinstate", reason: reason.trim() || null }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update the account.");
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
      <h2 className={ui.h3}>Account access</h2>
      <p className={`${ui.body} mt-1`}>
        Suspending signs the {role} out and blocks sign-in. Records, bookings and money owed are kept; nothing is
        deleted. Reasons are written to the audit log.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <label htmlFor="reason" className={`${ui.label} mt-3 block`}>Reason</label>
      <textarea id="reason" className={ui.textarea} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
      <div className="mt-3 flex flex-wrap gap-2">
        {status === "active" ? (
          <button type="button" className={ui.btnDanger} onClick={() => setStatus("suspended")} disabled={pending}>
            {pending ? "Suspending…" : "Suspend account"}
          </button>
        ) : (
          <button type="button" className={ui.btn} onClick={() => setStatus("active")} disabled={pending}>
            {pending ? "Restoring…" : "Reinstate account"}
          </button>
        )}
      </div>
    </section>
  );
}
