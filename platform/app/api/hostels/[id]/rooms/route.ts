import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne, transaction } from "@/lib/db";
import { ownedHostel, auditHostel } from "@/lib/hostel-write";
import { parseMoneyToMinor } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Create or replace a room category. Physical rooms are materialised in
 * room_inventory so bookings lock a real room, not a counter.
 *   POST   body: { name, occupancy, price, billing_period, total_rooms,
 *                  reservation_slots, facilities, description, room_numbers? }
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const name = String(body.name ?? "").trim().slice(0, 80);
  const occupancy = Number(body.occupancy);
  const priceMinor = parseMoneyToMinor(String(body.price ?? ""));
  const billing = String(body.billing_period ?? "year");
  const totalRooms = Number(body.total_rooms);
  const reservationSlots = Number(body.reservation_slots ?? 0);

  if (name.length < 2) return NextResponse.json({ error: "Enter a room category name." }, { status: 400 });
  if (!Number.isInteger(occupancy) || occupancy < 1 || occupancy > 8) {
    return NextResponse.json({ error: "Occupancy must be between 1 and 8 people." }, { status: 400 });
  }
  if (!priceMinor || priceMinor <= 0) return NextResponse.json({ error: "Enter a valid price in cedis." }, { status: 400 });
  if (!["year", "semester", "month"].includes(billing)) {
    return NextResponse.json({ error: "Choose a billing period." }, { status: 400 });
  }
  if (!Number.isInteger(totalRooms) || totalRooms < 1 || totalRooms > 400) {
    return NextResponse.json({ error: "Enter the number of rooms in this category." }, { status: 400 });
  }
  if (!Number.isInteger(reservationSlots) || reservationSlots < 0 || reservationSlots > totalRooms) {
    return NextResponse.json(
      { error: "Reservation slots must be between zero and the number of rooms." },
      { status: 400 },
    );
  }

  const existing = await queryOne<{ id: string }>(
    "select id from room_categories where hostel_id = $1 and lower(name) = lower($2)",
    [hostel.id, name],
  );
  if (existing) {
    return NextResponse.json({ error: "You already have a category with that name. Edit it instead." }, { status: 409 });
  }

  const facilities = Array.isArray(body.facilities)
    ? body.facilities.filter((item): item is string => typeof item === "string").slice(0, 20)
    : [];

  const categoryId = await transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(
      `insert into room_categories (hostel_id, name, occupancy, price_minor, billing_period, facilities,
                                    description, total_rooms, available_rooms, reservation_slots)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9) returning id`,
      [
        hostel.id,
        name,
        occupancy,
        priceMinor,
        billing,
        facilities,
        String(body.description ?? "").trim().slice(0, 800) || null,
        totalRooms,
        reservationSlots,
      ],
    );
    const id = inserted.rows[0].id;
    const supplied = Array.isArray(body.room_numbers)
      ? body.room_numbers.filter((item): item is string => typeof item === "string")
      : [];
    for (let index = 1; index <= totalRooms; index += 1) {
      const roomNumber = (supplied[index - 1] ?? String(index).padStart(2, "0")).slice(0, 16);
      await tx.query(
        "insert into room_inventory (room_category_id, room_number, status) values ($1, $2, 'available')",
        [id, roomNumber],
      );
    }
    return id;
  });

  await auditHostel("hostel.category_created", user.id, hostel.id, {
    category_id: categoryId,
    total_rooms: totalRooms,
    price_minor: priceMinor,
  });
  return NextResponse.json({ ok: true, category_id: categoryId });
}

/** Toggle a category on or off (it stays for history). */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const categoryId = String(body.category_id ?? "");
  const active = body.is_active === true;
  const result = await query(
    "update room_categories set is_active = $3, updated_at = now() where id = $1 and hostel_id = $2",
    [categoryId, hostel.id, active],
  );
  if (result.length === 0) {
    // `query` returns rows; use a dedicated existence check for clarity.
    const exists = await queryOne("select 1 from room_categories where id = $1 and hostel_id = $2", [categoryId, hostel.id]);
    if (!exists) return NextResponse.json({ error: "Room category not found." }, { status: 404 });
  }
  await auditHostel("hostel.category_status_changed", user.id, hostel.id, { category_id: categoryId, is_active: active });
  return NextResponse.json({ ok: true });
}
