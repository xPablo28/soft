import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction } from "@/lib/db";
import { commitRoomToReservation, refreshCategoryCounters } from "@/lib/inventory";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Manager confirms that a room has been allocated to a reservation.
 * The category row is locked, so two managers (or two requests) can never
 * commit the same last slot, and a physical room is committed when one is
 * allocated. One-month reservations move their compensation to `eligible`.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") {
    return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  }
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const allocationType = body.allocation_type === "specific_room" ? "specific_room" : "room_category";
  const roomId = typeof body.room_inventory_id === "string" ? body.room_inventory_id : null;

  const reservation = await queryOne<{
    id: string; hostel_id: string; room_category_id: string; student_id: string;
    status: string; manager_confirmation: string; manager_compensation_minor: string;
    package_code: string; expiry_date: string; reservation_ref: string; hostel_name: string; manager_id: string;
    hostel_is_demo: boolean;
  }>(
    `select r.id, r.hostel_id, r.room_category_id, r.student_id, r.status, r.manager_confirmation,
            r.manager_compensation_minor::text, r.package_code, r.expiry_date::text, r.reservation_ref,
            h.name as hostel_name, h.manager_id, h.is_demo as hostel_is_demo
       from reservations r join hostels h on h.id = r.hostel_id
      where r.id = $1`,
    [id],
  );
  if (!reservation || reservation.manager_id !== user.id) {
    return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  }
  if (reservation.manager_confirmation !== "pending") {
    return NextResponse.json({ error: "This reservation has already been decided." }, { status: 409 });
  }
  if (reservation.status !== "awaiting_manager") {
    return NextResponse.json({ error: "This reservation is not awaiting a decision." }, { status: 409 });
  }

  const result = await transaction(async (tx) => {
    // Serialise all decisions for this room category.
    const category = await tx.query<{ reservation_slots: number; reservation_slots_committed: number }>(
      "select reservation_slots, reservation_slots_committed from room_categories where id = $1 for update",
      [reservation.room_category_id],
    );
    const row = category.rows[0];
    if (!row) return { error: "Room category not found." as const };
    if (row.reservation_slots_committed >= row.reservation_slots) {
      return {
        error:
          "All reservation slots for this room category are already committed. Reject with a reason, or raise your reservation slots if you genuinely have more rooms to hold." as const,
      };
    }

    let allocatedRoom: string | null = null;
    if (allocationType === "specific_room") {
      if (!roomId) return { error: "Choose the room you are allocating." as const };
      const room = await tx.query<{ id: string; status: string; room_number: string }>(
        `select ri.id, ri.status, ri.room_number from room_inventory ri
          where ri.id = $1 and ri.room_category_id = $2 for update`,
        [roomId, reservation.room_category_id],
      );
      const roomRow = room.rows[0];
      if (!roomRow) return { error: "That room does not belong to this reservation's room category." as const };
      if (roomRow.status !== "available") {
        return {
          error: `Room ${roomRow.room_number} is not available (status: ${roomRow.status}). Choose another room.` as const,
        };
      }
      await tx.query(
        "update room_inventory set status = 'committed', reservation_id = $2, updated_at = now() where id = $1",
        [roomId, reservation.id],
      );
      allocatedRoom = roomRow.room_number;
    } else {
      // Category allocation still blocks one physical room from being sold.
      const committed = await commitRoomToReservation(tx, reservation.room_category_id, reservation.id);
      allocatedRoom = committed?.room_number ?? null;
    }

    const compensation = Number(reservation.manager_compensation_minor);
    await tx.query(
      `update reservations set status = 'allocation_confirmed', manager_confirmation = 'confirmed',
              allocation_type = $2, allocated_room_inventory_id = $3, allocated_room_number = $4,
              manager_confirmed_at = now(), manager_rejection_reason = null,
              manager_compensation_minor = case when $6::boolean then 0 else manager_compensation_minor end,
              compensation_status = case when $6::boolean then 'void' when $5::bigint > 0 then 'eligible' else compensation_status end,
              updated_at = now()
        where id = $1`,
      [reservation.id, allocationType, allocationType === "specific_room" ? roomId : null, allocatedRoom, compensation, reservation.hostel_is_demo],
    );

    if (!reservation.hostel_is_demo && compensation > 0) {
      const existing = await tx.query<{ id: string }>(
        "select id from manager_compensations where reservation_id = $1",
        [reservation.id],
      );
      if (existing.rows.length === 0) {
        const { nextReference } = await import("@/lib/references");
        const ref = await nextReference(tx, "compensation");
        await tx.query(
          `insert into manager_compensations (compensation_ref, manager_id, hostel_id, reservation_id,
                                              amount_minor, period, status, eligible_at)
           values ($1,$2,$3,$4,$5,$6,'eligible', now())`,
          [
            ref,
            reservation.manager_id,
            reservation.hostel_id,
            reservation.id,
            compensation,
            `${reservation.package_code} reservation ${reservation.reservation_ref}`,
          ],
        );
      }
    }

    await refreshCategoryCounters(tx, reservation.room_category_id);

    await notify(
      {
        userId: reservation.student_id,
        type: reservation.hostel_is_demo ? "demo_reservation_confirmed" : "reservation_confirmed",
        title: reservation.hostel_is_demo ? "Demo allocation simulated — no room guaranteed" : "Your reservation has been confirmed",
        body: reservation.hostel_is_demo
          ? `${reservation.reservation_ref} at ${reservation.hostel_name} is a presentation-only allocation simulation. No fee was collected, no real room is held and no accommodation is guaranteed.`
          : `${reservation.hostel_name} confirmed the allocation${allocatedRoom ? ` (room ${allocatedRoom})` : ""} for ${reservation.reservation_ref}, valid until ${reservation.expiry_date}.`,
        link: `/student/reservations/${reservation.id}`,
      },
      tx,
    );

    return { ok: true as const, allocatedRoom };
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 409 });

  await writeAudit({
    action: "reservation.allocation_confirmed",
    actorId: user.id,
    actorRole: "manager",
    entityType: "reservation",
    entityId: reservation.id,
    detail: { allocationType, room: result.allocatedRoom },
  });

  return NextResponse.json({ ok: true, allocated_room: result.allocatedRoom });
}
