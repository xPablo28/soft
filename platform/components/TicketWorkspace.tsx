"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { formatDateTime } from "@/lib/ui";

type Event = {
  id: string;
  event_type: string;
  detail: string | null;
  created_at: string;
  actor_name: string | null;
  actor_role: string | null;
};

type Links = {
  booking: { id: string; ref: string | null } | null;
  reservation: { id: string; ref: string | null } | null;
  user: { id: string; role: string };
};

const STATUSES = ["open", "under_review", "awaiting_information", "resolved", "closed"];
const PRIORITIES = ["low", "normal", "high", "urgent"];

function parseDetail(detail: string | null): Record<string, unknown> {
  if (!detail) return {};
  try {
    const parsed = JSON.parse(detail);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : { text: String(parsed) };
  } catch {
    return { text: detail };
  }
}

export function TicketWorkspace({
  ticketId,
  staffRole,
  currentPriority,
  currentStatus,
  events,
  description,
  links,
}: {
  ticketId: string;
  staffRole: string;
  currentPriority: string;
  currentStatus: string;
  events: Event[];
  description: string;
  links: Links;
}) {
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState(currentStatus);
  const [priority, setPriority] = useState(currentPriority);
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function send(body: Record<string, unknown>, key: string) {
    setPending(key);
    setError(null);
    try {
      const response = await fetch(`/api/admin/support/${ticketId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update the ticket.");
        setPending(null);
        return;
      }
      setReply("");
      setResolution("");
      router.refresh();
      setPending(null);
    } catch {
      setError("Could not reach the server.");
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className={ui.card}>
        <h2 className={ui.h3}>The customer&apos;s report</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">{description}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {links.booking && (
            <Link href={`/admin/bookings/${links.booking.id}`} className={ui.btnSmall}>Booking {links.booking.ref}</Link>
          )}
          {links.reservation && (
            <Link href={`/admin/reservations/${links.reservation.id}`} className={ui.btnSmall}>Reservation {links.reservation.ref}</Link>
          )}
          {links.user.role === "student" && <Link href={`/admin/students/${links.user.id}`} className={ui.btnSmall}>Student account</Link>}
          {links.user.role === "manager" && <Link href={`/admin/managers/${links.user.id}`} className={ui.btnSmall}>Manager account</Link>}
        </div>
      </section>

      <section className={ui.card}>
        <h2 className={ui.h3}>History</h2>
        <ol className="mt-2 space-y-2">
          {events.map((event) => {
            const detail = parseDetail(event.detail);
            const message = typeof detail.message === "string" ? detail.message : null;
            return (
              <li key={event.id} className="border-l-2 border-line pl-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-ink-500">{event.event_type.replace(/_/g, " ")}</span>
                  <span className="text-[11px] text-ink-400">{formatDateTime(event.created_at)}</span>
                  {event.actor_name && <span className="text-[11px] text-ink-500">{event.actor_name} ({event.actor_role})</span>}
                </div>
                {message ? (
                  <p className="mt-1 whitespace-pre-line text-sm text-ink-800">{message}</p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-ink-500">{Object.entries(detail).filter(([key]) => key !== "message").map(([key, value]) => `${key}: ${String(value)}`).join(" · ") || "—"}</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {error && <div role="alert" className={ui.bannerError}>{error}</div>}

      <section className={ui.card}>
        <h2 className={ui.h3}>Reply to the customer</h2>
        <p className={`${ui.body} mt-1`}>
          Replies are visible to the customer in their support centre and sent as a notification. Write what you have
          done, not internal notes.
        </p>
        <textarea className={`${ui.textarea} mt-3`} rows={4} value={reply} onChange={(event) => setReply(event.target.value)} maxLength={2000} placeholder="We have checked your payment and…" />
        <button type="button" className={`${ui.btn} mt-2`} onClick={() => send({ action: "reply", message: reply }, "reply")} disabled={pending !== null || reply.trim().length < 2}>
          {pending === "reply" ? "Sending…" : "Send reply"}
        </button>
      </section>

      <section className={ui.card}>
        <h2 className={ui.h3}>Case management</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="status" className="label">Status</label>
            <select id="status" className={ui.input} value={status} onChange={(event) => setStatus(event.target.value)}>
              {STATUSES.map((value) => <option key={value} value={value}>{value.replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="priority" className="label">Priority</label>
            <select id="priority" className={ui.input} value={priority} onChange={(event) => setPriority(event.target.value)} disabled={staffRole !== "admin"}>
              {PRIORITIES.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {staffRole !== "admin" && <p className="hint">Priority is set by administrators.</p>}
          </div>
        </div>
        {(status === "resolved" || status === "closed") && (
          <div className="mt-3">
            <label htmlFor="resolution" className="label">Resolution summary</label>
            <textarea id="resolution" className={ui.textarea} rows={2} value={resolution} onChange={(event) => setResolution(event.target.value)} maxLength={800} placeholder="What was agreed or done?" />
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={ui.btn} onClick={() => send({ action: "update", status, priority, resolution_summary: resolution }, "update")} disabled={pending !== null}>
            {pending === "update" ? "Saving…" : "Save changes"}
          </button>
          <button type="button" className={ui.btnSecondary} onClick={() => send({ action: "assign" }, "assign")} disabled={pending !== null}>
            {pending === "assign" ? "Assigning…" : "Assign to me"}
          </button>
        </div>
      </section>
    </div>
  );
}
