import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction } from "@/lib/db";
import { initializePayment } from "@/lib/payments";
import { nextReference } from "@/lib/references";
import { addDaysIso } from "@/lib/validation";
import { getSetting } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Packages = Record<string, { days: number; amount_minor: number }>;

const DAY_TO_PACKAGE: Record<number, string> = { 7: "one_week", 14: "two_weeks", 30: "one_month" };

/**
 * POST /api/reservations/extensions
 * Requests an extension. The expiry date only moves after payment is verified.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Students only." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const reservationId = String(body.reservation_id ?? "");
  const days = Number(body.requested_days);
  const packageCode = DAY_TO_PACKAGE[days];
  if (!packageCode) return NextResponse.json({ error: "Choose an extension period." }, { status: 400 });

  const reservation = await queryOne<{
    id: string;
    status: string;
    hostel_is_demo: boolean;
    expiry_date: string;
    hostel_id: string;
    manager_id: string;
    reservation_ref: string;
    extension_count: number;
  }>(
    `select r.id, r.status, h.is_demo as hostel_is_demo, r.expiry_date::text, r.hostel_id, h.manager_id, r.reservation_ref, r.extension_count
       from reservations r join hostels h on h.id = r.hostel_id
      where r.id = $1 and r.student_id = $2`,
    [reservationId, user.id],
  );
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  if (reservation.hostel_is_demo) {
    return NextResponse.json({ error: "Demo reservations are simulations and cannot be extended." }, { status: 409 });
  }
  if (!["allocation_confirmed", "accommodation_ready", "active"].includes(reservation.status)) {
    return NextResponse.json(
      { error: "This reservation can only be extended once the hostel has confirmed the allocation." },
      { status: 409 },
    );
  }
  if (new Date(reservation.expiry_date) < new Date()) {
    return NextResponse.json({ error: "This reservation has already expired." }, { status: 409 });
  }
  if (reservation.extension_count >= 4) {
    return NextResponse.json({ error: "Contact support for further extensions on this reservation." }, { status: 409 });
  }

  const pendingRequest = await queryOne(
    "select 1 from reservation_extensions where reservation_id = $1 and status = 'requested'",
    [reservation.id],
  );
  if (pendingRequest) {
    return NextResponse.json({ error: "An extension request is already awaiting payment." }, { status: 409 });
  }

  const packages = (await getSetting<Packages>("reservation_packages")) ?? {};
  const pkg = packages[packageCode];
  if (!pkg) return NextResponse.json({ error: "Extension pricing is not configured." }, { status: 500 });

  const extensionId = await transaction(async (tx) => {
    await nextReference(tx, "extension");
    const inserted = await tx.query<{ id: string }>(
      `insert into reservation_extensions (reservation_id, requested_days, amount_minor, status,
                                           previous_expiry_date, new_expiry_date, manager_id)
       values ($1,$2,$3,'requested',$4,$5,$6) returning id`,
      [reservation.id, days, pkg.amount_minor, reservation.expiry_date, addDaysIso(reservation.expiry_date, days), reservation.manager_id],
    );
    return inserted.rows[0].id;
  });

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const payment = await initializePayment({
      purpose: "extension",
      studentId: user.id,
      amountMinor: pkg.amount_minor,
      email: user.email,
      reservationId: reservation.id,
      callbackUrl: `${appUrl}/pay/return?payment=pending`,
      metadata: { extension_id: extensionId, days },
    });
    await transaction(async (tx) => {
      await tx.query("update payments set reservation_id = $2 where id = $1", [payment.paymentId, reservation.id]);
    });
    await writeAudit({
      action: "reservation.extension_requested",
      actorId: user.id,
      actorRole: "student",
      entityType: "reservation",
      entityId: reservation.id,
      detail: { days, amount_minor: pkg.amount_minor },
    });
    return NextResponse.json({
      ok: true,
      authorization_url: payment.authorizationUrl,
      amount_minor: pkg.amount_minor,
    });
  } catch (error) {
    await transaction(async (tx) => {
      await tx.query("delete from reservation_extensions where id = $1", [extensionId]);
    });
    return NextResponse.json(
      { error: (error as Error).message || "The payment provider could not be reached." },
      { status: 502 },
    );
  }
}
