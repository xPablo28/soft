import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction } from "@/lib/db";
import { holdRoom } from "@/lib/inventory";
import { nextReference } from "@/lib/references";
import { initializePayment } from "@/lib/payments";
import { daysBetween, isoDate } from "@/lib/validation";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";
import { getCommissionBasisPoints } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function appUrl(request: Request): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
}

/**
 * POST /api/bookings
 * Creates a pending booking, locks a physical room for 20 minutes and starts a
 * payment. The booking is only confirmed by a verified provider payment.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to book a room." }, { status: 401 });
  if (user.role !== "student") {
    return NextResponse.json({ error: "Only student accounts can book accommodation." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const categoryId = String(body.room_category_id ?? "");
  const start = isoDate(body.accommodation_start);
  const end = isoDate(body.accommodation_end);
  if (!/^[0-9a-f-]{36}$/i.test(categoryId)) {
    return NextResponse.json({ error: "Choose a room category." }, { status: 400 });
  }
  if (!start || !end) return NextResponse.json({ error: "Choose your move-in and move-out dates." }, { status: 400 });
  if (start < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "The move-in date cannot be in the past." }, { status: 400 });
  }
  if (daysBetween(start, end) < 30) {
    return NextResponse.json({ error: "The accommodation period must be at least 30 days." }, { status: 400 });
  }
  if (daysBetween(start, end) > 400) {
    return NextResponse.json({ error: "The accommodation period cannot exceed 400 days." }, { status: 400 });
  }
  if (body.accepted_terms !== true) {
    return NextResponse.json(
      { error: "Confirm that you have read the booking terms and the cancellation policy." },
      { status: 400 },
    );
  }

  const category = await queryOne<{
    id: string;
    name: string;
    price_minor: string;
    billing_period: string;
    hostel_id: string;
    hostel_name: string;
    hostel_status: string;
    is_demo: boolean;
    manager_id: string;
    available_rooms: number;
  }>(
    `select rc.id, rc.name, rc.price_minor::text, rc.billing_period, rc.hostel_id, rc.available_rooms,
            h.name as hostel_name, h.status as hostel_status, h.is_demo, h.manager_id
       from room_categories rc join hostels h on h.id = rc.hostel_id
      where rc.id = $1 and rc.is_active`,
    [categoryId],
  );
  if (!category) return NextResponse.json({ error: "That room category is not available." }, { status: 404 });
  if (category.hostel_status !== "approved") {
    return NextResponse.json({ error: "This hostel is not accepting bookings." }, { status: 409 });
  }

  const live = await queryOne(
    `select 1 from bookings where student_id = $1 and room_category_id = $2
       and status in ('pending_payment','confirmed','checked_in')`,
    [user.id, categoryId],
  );
  if (live) {
    return NextResponse.json(
      { error: "You already have a live booking for this room category. Check your dashboard." },
      { status: 409 },
    );
  }

  const basisPoints = await getCommissionBasisPoints();
  const totalMinor = Number(category.price_minor);

  const created = await transaction(async (tx) => {
    const lockedHostel = await tx.query<{ status: string }>("select status from hostels where id = $1 for update", [category.hostel_id]);
    if (lockedHostel.rows[0]?.status !== "approved") return null;
    const room = await holdRoom(tx, category.id);
    if (!room) return null;
    const ref = await nextReference(tx, "booking");
    const commission = Math.round((totalMinor * basisPoints) / 10000);
    const inserted = await tx.query<{ id: string }>(
      `insert into bookings (booking_ref, student_id, hostel_id, room_category_id, room_inventory_id,
                             room_number, accommodation_start, accommodation_end, billing_period,
                             total_minor, platform_commission_minor, manager_payout_minor, status,
                             hold_expires_at, student_notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending_payment', now() + interval '20 minutes', $13)
       returning id`,
      [
        ref,
        user.id,
        category.hostel_id,
        category.id,
        room.id,
        room.room_number,
        start,
        end,
        category.billing_period,
        totalMinor,
        commission,
        totalMinor - commission,
        typeof body.notes === "string" ? body.notes.slice(0, 500) : null,
      ],
    );
    await tx.query("update room_inventory set booking_id = $2 where id = $1", [room.id, inserted.rows[0].id]);
    return { id: inserted.rows[0].id, ref };
  });

  if (!created) {
    return NextResponse.json(
      { error: "No bookable room is available in this category right now. The listing may have changed; try again or choose another category." },
      { status: 409 },
    );
  }

  try {
    const payment = await initializePayment({
      purpose: "booking",
      studentId: user.id,
      amountMinor: totalMinor,
      email: user.email,
      bookingId: created.id,
      callbackUrl: `${appUrl(request)}/pay/return?payment=pending`,
      metadata: { booking_ref: created.ref, hostel_id: category.hostel_id },
      demo: category.is_demo,
    });
    await transaction(async (tx) => {
      await tx.query("update bookings set payment_id = $2 where id = $1", [created.id, payment.paymentId]);
      await tx.query("update payments set booking_id = $2 where id = $1", [payment.paymentId, created.id]);
    });
    await notify({
      userId: user.id,
      type: category.is_demo ? "demo_booking_ready" : "booking_pending",
      title: category.is_demo ? "Demo booking ready" : "Complete your booking payment",
      body: category.is_demo
        ? `${created.ref} is a presentation simulation for ${category.hostel_name}. No money is collected and no real room is reserved.`
        : `${created.ref} is reserved for 20 minutes while you pay ${category.hostel_name}.`,
      link: `/student/bookings/${created.id}`,
    });
    await writeAudit({
      action: "booking.created",
      actorId: user.id,
      actorRole: "student",
      entityType: "booking",
      entityId: created.id,
      detail: { booking_ref: created.ref, total_minor: totalMinor },
    });
    return NextResponse.json({
      ok: true,
      booking_id: created.id,
      booking_ref: created.ref,
      payment_id: payment.paymentId,
      authorization_url: payment.authorizationUrl,
      amount_minor: totalMinor,
    });
  } catch (error) {
    // Release the hold immediately if the provider cannot be reached.
    await transaction(async (tx) => {
      await tx.query("update bookings set status = 'cancelled', updated_at = now() where id = $1", [created.id]);
      await tx.query("update room_inventory set status = 'available', hold_expires_at = null where booking_id = $1", [
        created.id,
      ]);
    });
    return NextResponse.json(
      { error: (error as Error).message || "The payment provider could not be reached. Please try again." },
      { status: 502 },
    );
  }
}
