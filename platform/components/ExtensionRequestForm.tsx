"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

const OPTIONS = [
  { days: 7, amountMinor: 10000, label: "1 week", price: "GH₵100" },
  { days: 14, amountMinor: 15000, label: "2 weeks", price: "GH₵150" },
  { days: 30, amountMinor: 28000, label: "1 month", price: "GH₵280" },
];

export function ExtensionRequestForm({ reservationId, expiryDate }: { reservationId: string; expiryDate: string }) {
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/reservations/extensions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservation_id: reservationId, requested_days: days, reason }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not request the extension.");
        setPending(false);
        return;
      }
      window.location.href = payload.authorization_url ?? `/student/reservations/${reservationId}`;
    } catch {
      setError("Could not reach the server. Try again.");
      setPending(false);
    }
  }

  const option = OPTIONS.find((item) => item.days === days) ?? OPTIONS[0];

  return (
    <form onSubmit={submit} className={ui.card}>
      <h2 className={ui.h3}>Extend this reservation</h2>
      <p className={`${ui.body} mt-1`}>
        Current expiry {new Date(expiryDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. Extensions
        are subject to the manager still having a room available. The extension fee is the same as a new reservation
        for that period.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <div className="mt-3 space-y-2">
        {OPTIONS.map((item) => (
          <label
            key={item.days}
            className={`flex cursor-pointer items-center justify-between border px-3 py-2 text-sm ${
              days === item.days ? "border-flame-600 bg-flame-50/50" : "border-line"
            }`}
          >
            <span className="flex items-center gap-2">
              <input type="radio" name="days" checked={days === item.days} onChange={() => setDays(item.days)} className="accent-flame-700" />
              {item.label}
            </span>
            <span className="font-medium text-ink-900">{formatMoney(item.amountMinor)}</span>
          </label>
        ))}
      </div>
      <label htmlFor="reason" className="label mt-3">Reason (optional)</label>
      <textarea
        id="reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        className={ui.textarea}
        maxLength={500}
        placeholder="e.g. Admission results are expected later than planned."
      />
      <button type="submit" className={`${ui.btn} mt-3 w-full`} disabled={pending}>
        {pending ? "Starting payment…" : `Pay ${option.price} and request extension`}
      </button>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        The new expiry date applies only after the payment is verified.
      </p>
    </form>
  );
}
