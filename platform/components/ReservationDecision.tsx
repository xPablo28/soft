"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

type Room = { id: string; room_number: string; status: string };

export function ReservationDecision({
  reservationId,
  rooms,
  compensationMinor,
  packageCode,
  isDemo = false,
}: {
  reservationId: string;
  rooms: Room[];
  compensationMinor: number;
  packageCode: string;
  isDemo?: boolean;
}) {
  const router = useRouter();
  const available = rooms.filter((room) => room.status === "available");
  const [allocationType, setAllocationType] = useState<"specific_room" | "room_category">(
    available.length > 0 ? "specific_room" : "room_category",
  );
  const [roomId, setRoomId] = useState(available[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"confirm" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  async function confirm() {
    if (allocationType === "specific_room" && !roomId) {
      setError("Choose the room you are allocating, or choose a room-category allocation.");
      return;
    }
    setPending("confirm");
    setError(null);
    try {
      const response = await fetch(`/api/manager/reservations/${reservationId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allocation_type: allocationType, room_inventory_id: roomId || null }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not confirm the allocation.");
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

  async function reject() {
    if (reason.trim().length < 10) {
      setError("Give a short reason so the student and our team understand the decision.");
      return;
    }
    setPending("reject");
    setError(null);
    try {
      const response = await fetch(`/api/manager/reservations/${reservationId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not record the rejection.");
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
      <h2 className={ui.h2}>{isDemo ? "Simulate the allocation decision" : "Confirm the allocation"}</h2>
      <p className={`${ui.body} mt-1`}>
        {isDemo
          ? "This manager action demonstrates the reservation workflow only. No real room is held, no fee was collected and no manager compensation is due."
          : "Confirming means a room is genuinely set aside for this student for the whole reservation period. The room will not be offered to anyone else while the reservation is active."}
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}

      <fieldset className="mt-4">
        <legend className="label">How are you allocating?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={`cursor-pointer border p-3 text-sm ${allocationType === "specific_room" ? "border-flame-600 bg-flame-50/50" : "border-line"}`}>
            <span className="flex items-start gap-2">
              <input
                type="radio"
                name="allocation"
                checked={allocationType === "specific_room"}
                onChange={() => setAllocationType("specific_room")}
                className="mt-0.5 accent-flame-700"
              />
              <span>
                <span className="block font-medium text-ink-950">Specific room</span>
                <span className="mt-0.5 block text-xs text-ink-600">Allocate one physical room by number.</span>
              </span>
            </span>
          </label>
          <label className={`cursor-pointer border p-3 text-sm ${allocationType === "room_category" ? "border-flame-600 bg-flame-50/50" : "border-line"}`}>
            <span className="flex items-start gap-2">
              <input
                type="radio"
                name="allocation"
                checked={allocationType === "room_category"}
                onChange={() => setAllocationType("room_category")}
                className="mt-0.5 accent-flame-700"
              />
              <span>
                <span className="block font-medium text-ink-950">Agreed room category</span>
                <span className="mt-0.5 block text-xs text-ink-600">Commit a room of this category without fixing the number yet.</span>
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {allocationType === "specific_room" && (
        <div className="mt-3">
          <label htmlFor="room" className="label">Room</label>
          {available.length === 0 ? (
            <p className="text-sm text-amber-ink">
              No rooms in this category are available. You can confirm a room-category allocation if you can still
              provide a room of this type, or reject with a reason.
            </p>
          ) : (
            <select id="room" value={roomId} onChange={(event) => setRoomId(event.target.value)} className={ui.input}>
              {available.map((room) => (
                <option key={room.id} value={room.id}>Room {room.room_number}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {!isDemo && compensationMinor > 0 && packageCode === "one_month" && (
        <div className={`${ui.banner} mt-4`}>
          <p className="font-medium text-ink-950">Compensation of {formatMoney(compensationMinor)}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            This becomes eligible after you confirm the allocation and the room is held for the full one-month
            period. It is paid in the next settlement cycle.
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="button" className={ui.btn} onClick={confirm} disabled={pending !== null || (allocationType === "specific_room" && !roomId)}>
          {pending === "confirm" ? (isDemo ? "Simulating…" : "Confirming…") : isDemo ? "Simulate confirmation" : "Confirm allocation"}
        </button>
        <button type="button" className={ui.btnSecondary} onClick={() => setRejecting((value) => !value)} disabled={pending !== null}>
          {isDemo ? "Simulate rejection" : "Cannot honour this reservation"}
        </button>
      </div>

      {rejecting && (
        <div className="mt-3 border border-line bg-paper p-3">
          <label htmlFor="reason" className="label">Reason for rejection</label>
          <textarea id="reason" className={ui.textarea} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={600} />
          <p className="hint">
            {isDemo
              ? "This is a presentation-only rejection. No fee was collected, so no refund or alternative accommodation is involved."
              : "The student sees this reason. Our team reviews every rejection and manages the resolution, including a refund where the hostel cannot honour the reservation."}
          </p>
          <button type="button" className={ui.btnDanger + " mt-2"} onClick={reject} disabled={pending !== null}>
            {pending === "reject" ? "Recording…" : "Submit rejection"}
          </button>
        </div>
      )}
    </section>
  );
}
