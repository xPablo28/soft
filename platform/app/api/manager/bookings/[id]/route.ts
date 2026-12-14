import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction, query } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";
import { getAmbassadorRateMinor } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Manager advances a booking: confirmed -> checked_in -> completed.
 *
 * Completion is the event that makes an ambassador commission payable. It is
 * created (or promoted) only here, once, and only for a booking that was not
 * cancelled or refunded. No commission is ever paid for a registration.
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
  const action = String(body.action ?? "");
  if (!["checked_in", "completed"].includes(action)) {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  const booking = await queryOne<{
    id: string;
    status: string;
    student_id: string;
    booking_ref: string;
    hostel_name: string;
    manager_id: string;
    hostel_is_demo: boolean;
    ambassador_id: string | null;
    accommodation_start: string;
  }>(
    `select b.id, b.status, b.student_id, b.booking_ref, h.name as hostel_name, h.manager_id, h.is_demo as hostel_is_demo,
            b.ambassador_id, b.accommodation_start::text
       from bookings b join hostels h on h.id = b.hostel_id where b.id = $1`,
    [id],
  );
  if (!booking || booking.manager_id !== user.id) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (booking.hostel_is_demo) {
    return NextResponse.json({ error: "Presentation-only demo bookings cannot be checked in or completed." }, { status: 409 });
  }

  if (action === "checked_in") {
    if (booking.status !== "confirmed") {
      return NextResponse.json({ error: "Only a confirmed booking can be checked in." }, { status: 409 });
    }
    await query("update bookings set status = 'checked_in', updated_at = now() where id = $1", [booking.id]);
    await notify({
      userId: booking.student_id,
      type: "check_in_confirmed",
      title: "Check-in confirmed",
      body: `${booking.hostel_name} confirmed your check-in for ${booking.booking_ref}.`,
      link: `/student/bookings/${booking.id}`,
    });
    await writeAudit({
      action: "booking.checked_in",
      actorId: user.id,
      actorRole: "manager",
      entityType: "booking",
      entityId: booking.id,
    });
    return NextResponse.json({ ok: true, status: "checked_in" });
  }

  if (booking.status !== "checked_in") {
    return NextResponse.json({ error: "Check the student in before completing the stay." }, { status: 409 });
  }

  // Read settings before opening the transaction (see lib/fulfilment.ts).
  const ambassadorRate = booking.ambassador_id ? await getAmbassadorRateMinor() : 0;

  const result = await transaction(async (tx) => {
    await tx.query("update bookings set status = 'completed', updated_at = now() where id = $1", [booking.id]);

    let commissionCreated = false;
    if (booking.ambassador_id) {
      const rate = ambassadorRate;
      const existing = await tx.query<{ id: string; status: string }>(
        "select id, status from ambassador_commissions where booking_id = $1",
        [booking.id],
      );
      if (existing.rows.length === 0) {
        const { nextReference } = await import("@/lib/references");
        const ref = await nextReference(tx, "commission");
        await tx.query(
          `insert into ambassador_commissions (commission_ref, ambassador_id, booking_id, amount_minor, status)
           values ($1,$2,$3,$4,'pending')`,
          [ref, booking.ambassador_id, booking.id, rate],
        );
        commissionCreated = true;
      } else if (existing.rows[0].status === "void") {
        await tx.query("update ambassador_commissions set status = 'pending' where booking_id = $1", [booking.id]);
        commissionCreated = true;
      }
    }

    await notify(
      {
        userId: booking.student_id,
        type: "stay_completed",
        title: "Stay completed",
        body: `Your stay at ${booking.hostel_name} is recorded as complete. You can now review the hostel from your booking page.`,
        link: `/student/bookings/${booking.id}`,
      },
      tx,
    );

    return { commissionCreated };
  });

  await writeAudit({
    action: "booking.completed",
    actorId: user.id,
    actorRole: "manager",
    entityType: "booking",
    entityId: booking.id,
    detail: { ambassador_commission_created: result.commissionCreated },
  });

  return NextResponse.json({ ok: true, status: "completed", ambassador_commission: result.commissionCreated });
}
