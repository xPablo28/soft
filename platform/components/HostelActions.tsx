"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney, formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";
import type { Category } from "@/lib/hostel-detail";

type Package = {
  code: string;
  label: string;
  days: number;
  amountMinor: number;
  recommended: boolean;
};

const PACKAGES: Package[] = [
  { code: "one_week", label: "1 week", days: 7, amountMinor: 10000, recommended: false },
  { code: "two_weeks", label: "2 weeks", days: 14, amountMinor: 15000, recommended: true },
  { code: "one_month", label: "1 month", days: 30, amountMinor: 28000, recommended: false },
];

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
}: {
  hostelId: string;
  hostelName: string;
  categories: Category[];
  isSignedIn: boolean;
  isStudent: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"book" | "reserve">("book");
  const [categoryId, setCategoryId] = useState(categories.find((c) => c.available_rooms > 0)?.id ?? categories[0]?.id ?? "");
  const [pkg, setPkg] = useState<Package>(PACKAGES[1]);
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
  const reserveSlotAvailable =
    category && category.reservation_slots > category.reservation_slots_committed;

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
    if (mode === "reserve" && !reserveSlotAvailable) {
      setError(
        "This room category has no advance reservation slots available. Choose another category or book a room directly.",
      );
      return;
    }

    setPending(true);
    const endpoint = mode === "book" ? "/api/bookings" : "/api/reservations";
    const body =
      mode === "book"
        ? {
            hostel_id: hostelId,
            room_category_id: categoryId,
            accommodation_start: startDate,
            accommodation_end: endDate,
            accepted_terms: true,
          }
        : {
            hostel_id: hostelId,
            room_category_id: categoryId,
            package_code: pkg.code,
            start_date: startDate,
            accepted_terms: true,
          };

    try {
      const response = await fetch(endpoint, {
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

  const total =
    mode === "book" && category
      ? `${formatMoney(Number(category.price_minor))} for the ${category.billing_period}`
      : formatMoney(pkg.amountMinor);

  return (
    <form onSubmit={submit} className="border border-line bg-surface p-5">
      <div className="flex gap-1 border border-line p-0.5 text-sm">
        <button
          type="button"
          onClick={() => setMode("book")}
          aria-pressed={mode === "book"}
          className={`flex-1 rounded-sm px-2 py-1.5 font-medium ${mode === "book" ? "bg-teal-700 text-white" : "text-ink-700"}`}
        >
          Book a room
        </button>
        <button
          type="button"
          onClick={() => setMode("reserve")}
          aria-pressed={mode === "reserve"}
          className={`flex-1 rounded-sm px-2 py-1.5 font-medium ${mode === "reserve" ? "bg-teal-700 text-white" : "text-ink-700"}`}
        >
          Reserve in advance
        </button>
      </div>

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

        {mode === "book" ? (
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
        ) : (
          <>
            <fieldset>
              <legend className="label">Reservation period</legend>
              <div className="grid gap-2">
                {PACKAGES.map((item) => (
                  <label
                    key={item.code}
                    className={`flex cursor-pointer items-center justify-between gap-3 border px-3 py-2.5 ${
                      pkg.code === item.code ? "border-teal-600 bg-teal-50/50" : "border-line-strong"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="package"
                        value={item.code}
                        checked={pkg.code === item.code}
                        onChange={() => setPkg(item)}
                        className="accent-teal-700"
                      />
                      <span className="text-sm font-medium text-ink-900">{item.label}</span>
                      {item.recommended && (
                        <span className="rounded-sm bg-teal-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          Best value
                        </span>
                      )}
                    </span>
                    <span className="text-sm font-semibold text-ink-950">{formatMoney(item.amountMinor)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="reserve-start" className="label">Reservation starts</label>
              <input
                id="reserve-start"
                type="date"
                className={ui.input}
                value={startDate}
                min={todayIso()}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <p className={hintClass}>Expires {addDays(startDate, pkg.days)}. You can request an extension before then.</p>
            </div>
            {category && !reserveSlotAvailable && (
              <p className={ui.bannerError}>
                No advance reservation slots are open for {category.name}. Choose another category.
              </p>
            )}
          </>
        )}

        <div className="border-t border-line pt-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-600">{mode === "book" ? "Accommodation price" : "Reservation fee"}</span>
            <span className="text-lg font-semibold text-ink-950">{total}</span>
          </div>
          <p className={hintClass}>
            {mode === "book"
              ? "The room is held for 20 minutes while payment is verified. It is released automatically if payment fails."
              : "The hostel manager confirms the allocation before the reservation is confirmed. The fee covers the reservation period only, not the rent."}
          </p>
        </div>

        <label className="flex items-start gap-2 text-xs leading-relaxed text-ink-700">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 accent-teal-700" />
          <span>
            I have read the{" "}
            <a href={mode === "book" ? "/legal/terms" : "/legal/reservation-policy"} target="_blank" rel="noreferrer" className="text-teal-700 underline underline-offset-2">
              {mode === "book" ? "booking terms" : "reservation terms"}
            </a>{" "}
            and the{" "}
            <a href="/legal/refunds" target="_blank" rel="noreferrer" className="text-teal-700 underline underline-offset-2">
              cancellation and refund policy
            </a>
            .
          </span>
        </label>

        <button type="submit" className={`${ui.btn} w-full`} disabled={pending || !category}>
          {pending ? "Starting payment…" : isSignedIn ? (mode === "book" ? "Continue to payment" : "Pay reservation fee") : "Sign in to continue"}
        </button>
        <p className="text-center text-[11px] text-ink-500">
          Payment by card or mobile money through Paystack. Booking {hostelName}.
        </p>
      </div>
    </form>
  );
}

const hintClass = "mt-1 text-xs leading-relaxed text-ink-500";
