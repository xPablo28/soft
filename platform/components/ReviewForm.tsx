"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

const RATING_LABELS: Record<number, string> = { 1: "Poor", 2: "Below expectation", 3: "Acceptable", 4: "Good", 5: "Excellent" };

export function ReviewForm({ bookingId, hostelName }: { bookingId: string; hostelName: string }) {
  const router = useRouter();
  const [overall, setOverall] = useState(5);
  const [cleanliness, setCleanliness] = useState(5);
  const [security, setSecurity] = useState(5);
  const [location, setLocation] = useState(5);
  const [facilities, setFacilities] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: bookingId,
          overall_rating: overall,
          cleanliness_rating: cleanliness,
          security_rating: security,
          location_rating: location,
          facilities_rating: facilities,
          comment,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not submit the review.");
        setPending(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className={ui.card}>
      <h2 className={ui.h3}>Review {hostelName}</h2>
      <p className={`${ui.body} mt-1`}>
        Only students who have stayed here can review, so this review is marked as verified. Reviews are public.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      <div className="mt-3 space-y-2">
        {[
          { label: "Overall", value: overall, set: setOverall },
          { label: "Cleanliness", value: cleanliness, set: setCleanliness },
          { label: "Security", value: security, set: setSecurity },
          { label: "Location", value: location, set: setLocation },
          { label: "Facilities", value: facilities, set: setFacilities },
        ].map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-ink-700">{row.label}</span>
            <select
              value={row.value}
              onChange={(event) => row.set(Number(event.target.value))}
              className="h-8 rounded-sm border border-line-strong bg-surface px-2 text-sm"
              aria-label={`${row.label} rating`}
            >
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>
                  {value} — {RATING_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <label htmlFor="comment" className="label mt-3">Your review</label>
      <textarea
        id="comment"
        className={ui.textarea}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={1500}
        placeholder="What was the room, security and location actually like?"
      />
      <button type="submit" className={`${ui.btn} mt-3 w-full`} disabled={pending}>
        {pending ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
