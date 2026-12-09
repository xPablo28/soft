"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export function SettlementRunner({
  managerId,
  managerName,
  totalMinor,
}: {
  managerId: string;
  managerName: string;
  totalMinor: number;
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [start, setStart] = useState(today.slice(0, 8) + "01");
  const [end, setEnd] = useState(today);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function create() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manager_id: managerId, period_start: start, period_end: end, notes }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not create the settlement.");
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
    <div>
      {error && <div role="alert" className={`${ui.bannerError} mb-2`}>{error}</div>}
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor={`start-${managerId}`} className="label">Period start</label>
          <input id={`start-${managerId}`} type="date" value={start} onChange={(event) => setStart(event.target.value)} className="field h-9 text-xs" />
        </div>
        <div>
          <label htmlFor={`end-${managerId}`} className="label">Period end</label>
          <input id={`end-${managerId}`} type="date" value={end} onChange={(event) => setEnd(event.target.value)} className="field h-9 text-xs" />
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor={`notes-${managerId}`} className="label">Notes (optional)</label>
          <input id={`notes-${managerId}`} value={notes} onChange={(event) => setNotes(event.target.value)} className="field h-9 text-xs" maxLength={300} />
        </div>
        <button type="button" className={ui.btnSmall} onClick={create} disabled={pending}>
          {pending ? "Creating…" : `Create settlement (${formatMoney(totalMinor)})`}
        </button>
      </div>
      <p className="mt-1 text-[11px] text-ink-500">
        Creates one approved settlement for {managerName}. Bookings and compensations are attached once; they cannot be
        settled again.
      </p>
    </div>
  );
}
