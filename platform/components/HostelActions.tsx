"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney, formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";
import type { Category } from "@/lib/hostel-detail";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function HostelActions({
  hostelId,
  hostelName,
  categories,
  isSignedIn,
  isStudent,
  isDemo,
}: {
  hostelId: string;
  hostelName: string;
  categories: Category[];
  isSignedIn: boolean;
  isStudent: boolean;
  isDemo: boolean;
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories.find((c) => c.available_rooms > 0)?.id ?? categories[0]?.id ?? "");
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(() => {
    const date = new Date();
    date.setUTCFullYear(date.getUTCFullYear() + 1);
    return date.toISOString().slice(0, 10);
  });
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const category = categories.find((item) => item.id === categoryId) ?? null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!isSignedIn) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (!isStudent) {
      setError("Only student accounts can book or reserve accommodation.");
      return;
    }
    if (!category) {
      setError("Choose a room category.");
      return;
    }
    if (!accepted) {
      setError("Please confirm that you have read the terms.");
      return;
    }

    setPending(true);
    const body = {
      hostel_id: hostelId,
      room_category_id: categoryId,
      accommodation_start: startDate,
      accommodation_end: endDate,
      accepted_terms: true,
    };

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not start the payment.");
        setPending(false);
        return;
      }
      window.location.href = payload.authorization_url;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(false);
    }
  }

  const total = category
    ? `${formatMoney(Number(category.price_minor))} for the ${category.billing_period}`
    : "—";

  return (
    <form onSubmit={submit} className="border border-line bg-surface p-5">
      <h2 className="text-base font-semibold text-ink-950">{isDemo ? "Try the demo booking flow" : "Book a room"}</h2>
      <p className={hintClass}>
        {isDemo
          ? "Choose a sample room and dates to preview the booking steps. This will not reserve real accommodation."
          : "Choose a room category and the dates you want it for."}
      </p>

      {error && (
        <div role="alert" className={`${ui.bannerError} mt-3`}>
          {error}
        </div>
      )}

      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor="category" className="label">Room category</label>
          <select id="category" className={ui.input} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.length === 0 && <option value="">No room categories</option>}
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.occupancy} {item.occupancy === 1 ? "person" : "people"} ·{" "}
                {formatMoneyShort(Number(item.price_minor))} ({item.billing_period}) · {item.available_rooms} free
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="start" className="label">Move-in</label>
            <input id="start" type="date" className={ui.input} value={startDate} min={todayIso()} onChange={(event) => setStartDate(event.target.value)} />
          </div>
          <div>
            <label htmlFor="end" className="label">Move-out</label>
            <input id="end" type="date" className={ui.input} value={endDate} min={addDays(startDate, 30)} onChange={(event) => setEndDate(event.target.value)} />
          </div>
        </div>

        <div className="border-t border-line pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="text-sm text-ink-600">{isDemo ? "Illustrative room price" : "Accommodation price"}</span>
            <span className="text-lg font-semibold text-ink-950">{total}</span>
          </div>
          <p className={hintClass}>
            {isDemo
              ? "Demo only: checkout is simulated. No payment, refund or real room hold is created."
              : "The room is held for 20 minutes while payment is verified. It is released automatically if payment fails."}
          </p>
        </div>

        <label className="flex items-start gap-2 text-xs leading-relaxed text-ink-700">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 accent-flame-700" />
          <span>
            {isDemo ? (
              "I understand this is a presentation-only simulation. No money will be charged and no real room will be booked."
            ) : (
              <>
                I have read the{" "}
                <a href="/legal/terms" target="_blank" rel="noreferrer" className="text-flame-700 underline underline-offset-2">
                  booking terms
                </a>{" "}
                and the{" "}
                <a href="/legal/refunds" target="_blank" rel="noreferrer" className="text-flame-700 underline underline-offset-2">
                  cancellation and refund policy
                </a>
                .
              </>
            )}
          </span>
        </label>

        <button type="submit" className={`${ui.btn} w-full`} disabled={pending || !category}>
          {pending
            ? isDemo ? "Opening demo checkout…" : "Starting payment…"
            : isSignedIn
              ? isDemo ? "Simulate demo booking" : "Continue to payment"
              : isDemo ? "Sign in to try the demo" : "Sign in to continue"}
        </button>
        <p className="text-center text-[11px] text-ink-500">
          {isDemo
            ? "No charge or real accommodation. This presentation flow is clearly marked as a demo."
            : `Payment by card or mobile money through Paystack. Booking ${hostelName}.`}
        </p>
      </div>
    </form>
  );
}

const hintClass = "mt-1 text-xs leading-relaxed text-ink-500";
