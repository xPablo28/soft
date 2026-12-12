"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoneyShort } from "@/lib/money";
import { ui } from "@/lib/ui";

type Category = {
  id: string;
  name: string;
  occupancy: number;
  price_minor: string;
  billing_period: string;
  total_rooms: number;
  available_rooms: number;
  reservation_slots: number;
  reservation_slots_committed: number;
  is_active?: boolean;
};

type Room = { id: string; room_category_id: string; room_number: string; status: string };

const STATUS_LABEL: Record<string, string> = {
  available: "Available",
  held: "Held for payment",
  committed: "Reserved",
  occupied: "Occupied",
  maintenance: "Maintenance",
};

export function RoomManager({
  hostelId,
  categories,
  inventory,
}: {
  hostelId: string;
  categories: Category[];
  inventory: Room[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showNew, setShowNew] = useState(categories.length === 0);

  async function addCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/hostels/${hostelId}/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          occupancy: Number(data.get("occupancy")),
          price: data.get("price"),
          billing_period: data.get("billing_period"),
          total_rooms: Number(data.get("total_rooms")),
          reservation_slots: Number(data.get("reservation_slots")),
          description: data.get("description"),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not add the room category.");
        setPending(false);
        return;
      }
      form.reset();
      setShowNew(false);
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  async function updateRoom(roomId: string, status: string) {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/hostels/${hostelId}/rooms/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inventory_id: roomId, status }),
    }).catch(() => null);
    void response;
    router.refresh();
    setPending(false);
  }

  return (
    <div className="space-y-6">
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}

      {categories.length === 0 && (
        <div className={ui.banner}>
          No room categories yet. Add one and the physical rooms are created automatically, so each can be booked,
          held or reserved individually.
        </div>
      )}

      {categories.map((category) => {
        const rooms = inventory.filter((room) => room.room_category_id === category.id);
        return (
          <section key={category.id} className={ui.card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-950">{category.name}</h2>
                <p className="mt-0.5 text-xs text-ink-500">
                  Sleeps {category.occupancy} · {formatMoneyShort(Number(category.price_minor))} per {category.billing_period} ·{" "}
                  {category.available_rooms} of {category.total_rooms} rooms available
                </p>
              </div>
              <div className="text-right text-xs text-ink-600">
                <p>
                  Reservation slots: {category.reservation_slots_committed} committed of {category.reservation_slots}
                </p>
                <p className="text-[11px] text-ink-500">Managers can only commit the slots they declared here.</p>
              </div>
            </div>

            <table className={`${ui.table} mt-4`}>
              <thead>
                <tr>
                  <th className={ui.th}>Room</th>
                  <th className={ui.th}>Status</th>
                  <th className={ui.th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.id}>
                    <td className={ui.td}>{room.room_number}</td>
                    <td className={ui.td}>{STATUS_LABEL[room.status] ?? room.status}</td>
                    <td className={ui.td}>
                      {["available", "maintenance"].includes(room.status) ? (
                        <button
                          type="button"
                          className={ui.btnSmall}
                          disabled={pending}
                          onClick={() => updateRoom(room.id, room.status === "available" ? "maintenance" : "available")}
                        >
                          {room.status === "available" ? "Take out of service" : "Return to service"}
                        </button>
                      ) : (
                        <span className="text-xs text-ink-500">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      <section className={ui.card}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-950">Add a room category</h2>
          {categories.length > 0 && (
            <button type="button" onClick={() => setShowNew((value) => !value)} className="text-xs text-flame-700 underline underline-offset-2">
              {showNew ? "Hide" : "Show form"}
            </button>
          )}
        </div>
        {showNew && (
          <form onSubmit={addCategory} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cat-name" className="label">Category name</label>
              <input id="cat-name" name="name" className={ui.input} placeholder="e.g. Single room, ensuite" required />
            </div>
            <div>
              <label htmlFor="cat-occupancy" className="label">Sleeps</label>
              <input id="cat-occupancy" name="occupancy" type="number" min={1} max={8} defaultValue={1} className={ui.input} required />
            </div>
            <div>
              <label htmlFor="cat-price" className="label">Price per billing period (GH₵)</label>
              <input id="cat-price" name="price" inputMode="decimal" placeholder="2400.00" className={ui.input} required />
            </div>
            <div>
              <label htmlFor="cat-billing" className="label">Billed</label>
              <select id="cat-billing" name="billing_period" className={ui.input}>
                <option value="year">Per academic year</option>
                <option value="semester">Per semester</option>
                <option value="month">Per month</option>
              </select>
            </div>
            <div>
              <label htmlFor="cat-rooms" className="label">Number of rooms</label>
              <input id="cat-rooms" name="total_rooms" type="number" min={1} max={400} defaultValue={1} className={ui.input} required />
            </div>
            <div>
              <label htmlFor="cat-slots" className="label">Advance reservation slots</label>
              <input id="cat-slots" name="reservation_slots" type="number" min={0} max={400} defaultValue={0} className={ui.input} />
              <p className="hint">How many rooms you will hold for advance reservations. Reserved rooms cannot be sold to anyone else during the reservation.</p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cat-description" className="label">Description</label>
              <textarea id="cat-description" name="description" className={ui.textarea} rows={2} maxLength={800} />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={ui.btn} disabled={pending}>
                {pending ? "Adding…" : "Add room category"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
