import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction } from "@/lib/db";
import { refreshCategoryCounters, releaseCommittedRoom } from "@/lib/inventory";
import { notify, notifyMany } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A manager rejects an allocation. The reservation moves to `rejected` and the
 * case is handed to platform staff: the student is told, administrators are
 * notified and a resolution (usually a refund) is managed from the admin
 * console. Rejections are never silently dropped.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const reason = String(body.reason ?? "").trim();
  if (reason.length < 10) {
    return NextResponse.json({ error: "Give a short reason for the rejection." }, { status: 400 });
  }

  const reservation = await queryOne<{
    id: string; student_id: string; room_category_id: string; status: string; manager_confirmation: string;
    reservation_ref: string; hostel_name: string; manager_id: string; allocated_room_inventory_id: string | null;
  }>(
    `select r.id, r.student_id, r.room_category_id, r.status, r.manager_confirmation, r.reservation_ref,
            h.name as hostel_name, h.manager_id, r.allocated_room_inventory_id
       from reservations r join hostels h on h.id = r.hostel_id where r.id = $1`,
    [id],
  );
  if (!reservation || reservation.manager_id !== user.id) {
    return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  }
  if (reservation.status !== "awaiting_manager" || reservation.manager_confirmation !== "pending") {
    return NextResponse.json({ error: "This reservation cannot be rejected at this stage." }, { status: 409 });
  }

  await transaction(async (tx) => {
    await tx.query(
      `update reservations set status = 'rejected', manager_confirmation = 'rejected',
              manager_rejection_reason = $2, manager_confirmed_at = now(),
              compensation_status = 'void', updated_at = now()
        where id = $1`,
      [reservation.id, reason],
    );
    if (reservation.allocated_room_inventory_id) {
      await releaseCommittedRoom(tx, reservation.allocated_room_inventory_id);
    }
    await refreshCategoryCounters(tx, reservation.room_category_id);
    await notify(
      {
        userId: reservation.student_id,
        type: "reservation_rejected",
        title: "The hostel could not confirm your reservation",
        body: `${reservation.hostel_name} could not allocate a room for ${reservation.reservation_ref}: ${reason}. Our team is reviewing the case and will contact you about a refund or an alternative.`,
        link: `/student/reservations/${reservation.id}`,
      },
      tx,
    );
    const admins = await tx.query<{ id: string }>("select id from users where role = 'admin' and status = 'active'");
    await notifyMany(
      admins.rows.map((admin) => ({
        userId: admin.id,
        type: "reservation_rejected_admin",
        title: "Reservation rejected by hostel manager",
        body: `${reservation.reservation_ref} at ${reservation.hostel_name} was rejected: ${reason}. A refund decision is needed.`,
        link: `/admin/reservations/${reservation.id}`,
      })),
      tx,
    );
  });

  await writeAudit({
    action: "reservation.rejected_by_manager",
    actorId: user.id,
    actorRole: "manager",
    entityType: "reservation",
    entityId: reservation.id,
    detail: { reason },
  });
  return NextResponse.json({ ok: true });
}
