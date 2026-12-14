"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function HostelModeration({ hostelId, status, notes }: { hostelId: string; status: string; notes: string | null }) {
  const router = useRouter();
  const [note, setNote] = useState(notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function act(action: "approve" | "reject" | "suspend" | "reinstate") {
    if (action === "reject" && note.trim().length < 10) {
      setError("Write the reason you are returning the listing. The manager sees it.");
      return;
    }
    setPending(action);
    setError(null);
    try {
      const response = await fetch(`/api/admin/hostels/${hostelId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note.trim() || null }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update the listing.");
        setPending(null);
        return;
      }
      router.refresh();
      setPending(null);
    } catch {
      setError("Could not reach the server.");
      setPending(null);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h3}>Verification decision</h2>
      <p className={`${ui.body} mt-1`}>
        Approving publishes the listing to students. Returning it keeps it private and sends your note to the manager.
        Suspending removes an approved listing from public view without deleting its records.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <div className="mt-3">
        <label htmlFor="note" className="label">Reviewer note</label>
        <textarea id="note" className={ui.textarea} rows={4} value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder="Required when returning a listing. Optional when approving." />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {status !== "approved" && (
          <button type="button" className={ui.btn} onClick={() => act("approve")} disabled={pending !== null}>
            {pending === "approve" ? "Approving…" : "Approve listing"}
          </button>
        )}
        {status === "submitted" && (
          <button type="button" className={ui.btnSecondary} onClick={() => act("reject")} disabled={pending !== null}>
            {pending === "reject" ? "Returning…" : "Return to manager"}
          </button>
        )}
        {status === "approved" && (
          <button type="button" className={ui.btnDanger} onClick={() => act("suspend")} disabled={pending !== null}>
            {pending === "suspend" ? "Suspending…" : "Suspend listing"}
          </button>
        )}
        {status === "suspended" && (
          <button type="button" className={ui.btnSecondary} onClick={() => act("reinstate")} disabled={pending !== null}>
            {pending === "reinstate" ? "Restoring…" : "Restore listing"}
          </button>
        )}
      </div>
    </section>
  );
}
