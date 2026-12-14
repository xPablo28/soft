"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { TICKET_CATEGORIES } from "@/lib/ticket-categories";

type Related = { id: string; label: string };

export function SupportForm({
  bookings = [],
  reservations = [],
  signedIn = true,
}: {
  bookings?: Related[];
  reservations?: Related[];
  signedIn?: boolean;
}) {
  const router = useRouter();
  const [category, setCategory] = useState("reservation");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [reservationId, setReservationId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!signedIn) {
      router.push("/login?next=/support");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject,
          description,
          booking_id: bookingId || null,
          reservation_id: reservationId || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not open the case.");
        setPending(false);
        return;
      }
      setDone(payload.ticket_ref);
      setPending(false);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className={ui.bannerSuccess}>
        <p className="font-semibold">Case {done} has been opened.</p>
        <p className="mt-1">
          Our support team will review it and reply in the support centre. Keep the case reference for your records.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={ui.card + " space-y-4"}>
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      <div>
        <label htmlFor="category" className="label">What is this about?</label>
        <select id="category" value={category} onChange={(event) => setCategory(event.target.value)} className={ui.input}>
          {TICKET_CATEGORIES.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </div>
      {(reservations.length > 0 || bookings.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {reservations.length > 0 && (
            <div>
              <label htmlFor="reservation" className="label">Related reservation (optional)</label>
              <select id="reservation" value={reservationId} onChange={(event) => setReservationId(event.target.value)} className={ui.input}>
                <option value="">None</option>
                {reservations.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </div>
          )}
          {bookings.length > 0 && (
            <div>
              <label htmlFor="booking" className="label">Related booking (optional)</label>
              <select id="booking" value={bookingId} onChange={(event) => setBookingId(event.target.value)} className={ui.input}>
                <option value="">None</option>
                {bookings.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      <div>
        <label htmlFor="subject" className="label">Subject</label>
        <input id="subject" value={subject} onChange={(event) => setSubject(event.target.value)} className={ui.input} maxLength={140} required />
      </div>
      <div>
        <label htmlFor="description" className="label">Describe the problem</label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={ui.textarea}
          rows={6}
          maxLength={4000}
          required
          placeholder="Include dates, amounts and any transaction references. Do not include card numbers or PINs."
        />
      </div>
      <button type="submit" className={ui.btn} disabled={pending}>
        {pending ? "Opening case…" : signedIn ? "Open support case" : "Sign in to open a case"}
      </button>
    </form>
  );
}
