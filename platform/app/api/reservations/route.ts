import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, transaction } from "@/lib/db";
import { nextReference } from "@/lib/references";
import { initializePayment } from "@/lib/payments";
import { addDaysIso, isoDate } from "@/lib/validation";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";
import { getSetting } from "@/lib/settings";
import { refreshCategoryCounters } from "@/lib/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Packages = Record<
  string,
  { label: string; days: number; amount_minor: number; platform_share_minor: number; manager_compensation_minor: number }
>;

/**
 * POST /api/reservations
 * Advance reservation. The price is read from platform settings, never
 * from the request. A reservation slot is checked under a row lock so managers
 * cannot over-commit inventory.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to reserve a room." }, { status: 401 });
  if (user.role !== "student") {
    return NextResponse.json({ error: "Only student accounts can make reservations." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const categoryId = String(body.room_category_id ?? "");
  const packageCode = String(body.package_code ?? "");
  const startDate = isoDate(body.start_date) ?? new Date().toISOString().slice(0, 10);
  if (!/^[0-9a-f-]{36}$/i.test(categoryId)) {
    return NextResponse.json({ error: "Choose a room category." }, { status: 400 });
  }
  if (startDate < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "The reservation cannot start in the past." }, { status: 400 });
  }
  if (body.accepted_terms !== true) {
    return NextResponse.json({ error: "Confirm that you have read the reservation terms." }, { status: 400 });
  }

  const packages = (await getSetting<Packages>("reservation_packages")) ?? {};
  const pkg = packages[packageCode];
  if (!pkg) return NextResponse.json({ error: "Choose a reservation period." }, { status: 400 });

  const category = await queryOne<{
    id: string;
    name: string;
    hostel_id: string;
    hostel_name: string;
    hostel_status: string;
    is_demo: boolean;
    manager_id: string;
    reservation_slots: number;
    reservation_slots_committed: number;
    university_id: string | null;
  }>(
    `select rc.id, rc.name, rc.hostel_id, h.name as hostel_name, h.status as hostel_status, h.is_demo, h.manager_id,
            rc.reservation_slots, rc.reservation_slots_committed,
            (select c.university_id from campuses c where c.id = h.campus_id) as university_id
       from room_categories rc join hostels h on h.id = rc.hostel_id
      where rc.id = $1 and rc.is_active`,
    [categoryId],
  );
  if (!category) return NextResponse.json({ error: "That room category is not available." }, { status: 404 });
  if (category.hostel_status !== "approved") {
    return NextResponse.json({ error: "This hostel is not accepting reservations." }, { status: 409 });
  }

  const existing = await queryOne(
    `select 1 from reservations
      where student_id = $1 and hostel_id = $2 and status in ('pending_payment','awaiting_manager','allocation_confirmed','accommodation_ready','active')`,
    [user.id, category.hostel_id],
  );
  if (existing) {
    return NextResponse.json(
      { error: "You already have a live reservation at this hostel. Manage it from your dashboard." },
      { status: 409 },
    );
  }

  const expiry = addDaysIso(startDate, pkg.days);

  const created = await transaction(async (tx) => {
    const lockedHostel = await tx.query<{ status: string }>("select status from hostels where id = $1 for update", [category.hostel_id]);
    if (lockedHostel.rows[0]?.status !== "approved") return { error: "closed" as const };
    // Lock the category so two students cannot claim the last slot.
    const locked = await tx.query<{ reservation_slots: number; reservation_slots_committed: number }>(
      "select reservation_slots, reservation_slots_committed from room_categories where id = $1 for update",
      [category.id],
    );
    const row = locked.rows[0];
    if (!row || row.reservation_slots_committed >= row.reservation_slots) return { error: "capacity" as const };

    const ref = await nextReference(tx, "reservation");
    const profile = await tx.query<{ admission_status: string }>(
      "select admission_status from student_profiles where user_id = $1",
      [user.id],
    );

    const inserted = await tx.query<{ id: string }>(
      `insert into reservations (reservation_ref, student_id, hostel_id, room_category_id, university_id,
                                 package_code, package_days, amount_minor, platform_share_minor,
                                 manager_compensation_minor, start_date, expiry_date, status,
                                 student_accepted_terms_at, admission_status_at_reservation)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending_payment', now(), $13)
       returning id`,
      [
        ref,
        user.id,
        category.hostel_id,
        category.id,
        category.university_id,
        packageCode,
        pkg.days,
        pkg.amount_minor,
        category.is_demo ? 0 : pkg.platform_share_minor,
        category.is_demo ? 0 : pkg.manager_compensation_minor,
        startDate,
        expiry,
        profile.rows[0]?.admission_status ?? null,
      ],
    );
    return { id: inserted.rows[0].id, ref, error: null } as const;
  });

  if (created.error) {
    return NextResponse.json(
      {
        error: created.error === "closed"
          ? "This hostel is no longer accepting reservations."
          : "All advance reservation slots for this room category are committed. You can book a room directly if one is available.",
      },
      { status: 409 },
    );
  }

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const payment = await initializePayment({
      purpose: "reservation",
      studentId: user.id,
      amountMinor: pkg.amount_minor,
      email: user.email,
      reservationId: created.id,
      callbackUrl: `${appUrl}/pay/return?payment=pending`,
      metadata: { reservation_ref: created.ref, package: packageCode, hostel_id: category.hostel_id },
      demo: category.is_demo,
    });
    await transaction(async (tx) => {
      await tx.query("update reservations set payment_id = $2 where id = $1", [created.id, payment.paymentId]);
      await tx.query("update payments set reservation_id = $2 where id = $1", [payment.paymentId, created.id]);
      await refreshCategoryCounters(tx, category.id);
    });
    await notify({
      userId: user.id,
      type: category.is_demo ? "demo_reservation_ready" : "reservation_pending",
      title: category.is_demo ? "Demo reservation ready" : "Complete your reservation payment",
      body: category.is_demo
        ? `${created.ref} — ${pkg.label} at ${category.hostel_name}. This is a no-money presentation simulation; no room is guaranteed.`
        : `${created.ref} — ${pkg.label} at ${category.hostel_name}. Pay the reservation fee to send it to the hostel.`,
      link: `/student/reservations/${created.id}`,
    });
    await writeAudit({
      action: "reservation.created",
      actorId: user.id,
      actorRole: "student",
      entityType: "reservation",
      entityId: created.id,
      detail: { package: packageCode, amount_minor: pkg.amount_minor },
    });
    return NextResponse.json({
      ok: true,
      reservation_id: created.id,
      reservation_ref: created.ref,
      payment_id: payment.paymentId,
      authorization_url: payment.authorizationUrl,
      amount_minor: pkg.amount_minor,
    });
  } catch (error) {
    await transaction(async (tx) => {
      await tx.query("update reservations set status = 'cancelled', updated_at = now() where id = $1", [created.id]);
    });
    return NextResponse.json(
      { error: (error as Error).message || "The payment provider could not be reached. Please try again." },
      { status: 502 },
    );
  }
}
