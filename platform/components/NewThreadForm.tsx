"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function NewThreadForm({
  bookingId,
  reservationId,
  role,
}: {
  bookingId: string | null;
  reservationId: string | null;
  role: string;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState(
    bookingId ? "Arrival and check-in details" : reservationId ? "Reservation coordination" : "Accommodation enquiry",
  );
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body, booking_id: bookingId, reservation_id: reservationId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not start the conversation.");
        setPending(false);
        return;
      }
      router.push(`/messages/${payload.thread_id}`);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className={ui.card + " space-y-4"}>
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      {!bookingId && !reservationId && role === "student" && (
        <div className={ui.banner}>
          To message a hostel manager, open the conversation from a booking or reservation. This keeps messages tied
          to a real transaction.
        </div>
      )}
      <div>
        <label htmlFor="subject" className="label">Subject</label>
        <input id="subject" className={ui.input} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={140} required />
      </div>
      <div>
        <label htmlFor="body" className="label">Message</label>
        <textarea
          id="body"
          className={ui.textarea}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={6}
          maxLength={4000}
          required
          placeholder="Share only the details needed for accommodation coordination."
        />
      </div>
      <button type="submit" className={ui.btn} disabled={pending || body.trim().length < 5}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
