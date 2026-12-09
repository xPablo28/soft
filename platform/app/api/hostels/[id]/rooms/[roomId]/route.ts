import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne, transaction } from "@/lib/db";
import { ownedHostel, auditHostel } from "@/lib/hostel-write";
import { parseMoneyToMinor } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = new Set(["available", "maintenance"]);

/** Manager edits a room category's price, slots or description. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string; roomId: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id, roomId } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  const category = await queryOne<{ id: string; total_rooms: number }>(
    "select id, total_rooms from room_categories where id = $1 and hostel_id = $2",
    [roomId, hostel.id],
  );
  if (!category) return NextResponse.json({ error: "Room category not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const priceMinor = body.price === undefined ? null : parseMoneyToMinor(String(body.price));
  if (body.price !== undefined && (!priceMinor || priceMinor <= 0)) {
    return NextResponse.json({ error: "Enter a valid price in cedis." }, { status: 400 });
  }
  const slots = body.reservation_slots === undefined ? null : Number(body.reservation_slots);
  if (slots !== null && (!Number.isInteger(slots) || slots < 0 || slots > category.total_rooms)) {
    return NextResponse.json({ error: "Reservation slots must be between zero and the total rooms." }, { status: 400 });
  }
  const committed = await queryOne<{ count: string }>(
    `select count(*)::text as count from reservations
      where room_category_id = $1 and manager_confirmation = 'confirmed'
        and status in ('awaiting_manager','allocation_confirmed','accommodation_ready','active')`,
    [category.id],
  );
  if (slots !== null && slots < Number(committed?.count ?? 0)) {
    return NextResponse.json(
      { error: `You already have ${committed?.count} committed reservations. Slots cannot go below that.` },
      { status: 409 },
    );
  }

  await query(
    `update room_categories set
       price_minor = coalesce($3, price_minor),
       reservation_slots = coalesce($4, reservation_slots),
       description = coalesce($5, description),
       occupancy = coalesce($6, occupancy),
       is_active = coalesce($7, is_active),
       updated_at = now()
     where id = $1 and hostel_id = $2`,
    [
      category.id,
      hostel.id,
      priceMinor,
      slots,
      typeof body.description === "string" ? body.description.slice(0, 800) : null,
      body.occupancy === undefined ? null : Number(body.occupancy),
      typeof body.is_active === "boolean" ? body.is_active : null,
    ],
  );
  await auditHostel("hostel.category_updated", user.id, hostel.id, { category_id: category.id });
  return NextResponse.json({ ok: true });
}

/** Take a physical room out of service or return it, without touching live bookings. */
export async function POST(request: Request, context: { params: Promise<{ id: string; roomId: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id, roomId } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const inventoryId = String(body.inventory_id ?? "");
  const status = String(body.status ?? "");
  if (!STATUSES.has(status)) {
    return NextResponse.json({ error: "Choose available or maintenance." }, { status: 400 });
  }

  const room = await queryOne<{ id: string; status: string; category_hostel: string }>(
    `select ri.id, ri.status, rc.hostel_id as category_hostel from room_inventory ri
       join room_categories rc on rc.id = ri.room_category_id
      where ri.id = $1 and rc.id = $2 and rc.hostel_id = $3`,
    [inventoryId, roomId, hostel.id],
  );
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  if (["held", "committed", "occupied"].includes(room.status)) {
    return NextResponse.json(
      { error: "This room is held, reserved or occupied and cannot be changed here." },
      { status: 409 },
    );
  }

  await transaction(async (tx) => {
    await tx.query("update room_inventory set status = $2, updated_at = now() where id = $1", [room.id, status]);
    await tx.query(
      `update room_categories rc set
         available_rooms = coalesce((select count(*) from room_inventory ri
                                      where ri.room_category_id = rc.id and ri.status = 'available'), 0),
         updated_at = now()
       where rc.id = $1`,
      [roomId],
    );
  });
  await auditHostel("hostel.room_status_changed", user.id, hostel.id, { inventory_id: room.id, status });
  return NextResponse.json({ ok: true });
}
