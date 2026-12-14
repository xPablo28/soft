import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { createAndProcessRefund } from "@/lib/refunds";
import { parseMoneyToMinor } from "@/lib/money";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Administrator records and processes a refund against a paid transaction.
 * The route accepts either reservation_id or booking_id, resolves the paid
 * payment itself (never trusting a browser-supplied payment id) and defers to
 * lib/refunds for provider processing and ledger entries.
 */
export async function POST(request: Request) {
  const admin = await currentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const suppliedPaymentId = typeof body.payment_id === "string" && body.payment_id ? body.payment_id : null;
  let reservationId = typeof body.reservation_id === "string" && body.reservation_id ? body.reservation_id : null;
  let bookingId = typeof body.booking_id === "string" && body.booking_id ? body.booking_id : null;
  if (!reservationId && !bookingId && !suppliedPaymentId) {
    return NextResponse.json({ error: "Specify the reservation, booking or payment to refund." }, { status: 400 });
  }

  const payment = await queryOne<{
    id: string; amount_minor: string; status: string; provider: string; reservation_id: string | null; booking_id: string | null;
  }>(
    suppliedPaymentId
      ? "select id, amount_minor, status, provider, reservation_id, booking_id from payments where id = $1"
      : reservationId
        ? "select id, amount_minor, status, provider, reservation_id, booking_id from payments where reservation_id = $1 order by created_at desc limit 1"
        : "select id, amount_minor, status, provider, reservation_id, booking_id from payments where booking_id = $1 order by created_at desc limit 1",
    [suppliedPaymentId ?? reservationId ?? bookingId],
  );
  if (!payment) return NextResponse.json({ error: "No payment is attached to that record." }, { status: 404 });
  // Trust the stored links over anything the browser could send.
  reservationId = payment.reservation_id;
  bookingId = payment.booking_id;
  if (payment.provider === "demo") {
    return NextResponse.json({ error: "Presentation-only demo checkouts are not payments and cannot be refunded." }, { status: 409 });
  }
  if (payment.status !== "paid") {
    return NextResponse.json({ error: "Only a paid transaction can be refunded." }, { status: 409 });
  }

  const rawAmount = typeof body.amount === "string" ? body.amount.trim() : "";
  const parsedAmount = rawAmount ? parseMoneyToMinor(rawAmount) : null;
  const amountMinor = parsedAmount ?? undefined;
  if (rawAmount && amountMinor === undefined) return NextResponse.json({ error: "Enter a valid amount." }, { status: 400 });

  const result = await createAndProcessRefund({
    adminId: admin.id,
    paymentId: payment.id,
    reservationId,
    bookingId,
    amountMinor,
    reason: String(body.reason ?? ""),
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });

  await writeAudit({
    action: "refund.completed",
    actorId: admin.id,
    actorRole: "admin",
    entityType: reservationId ? "reservation" : "booking",
    entityId: reservationId ?? bookingId,
    detail: { refund_ref: result.refund_ref, amount_minor: amountMinor ?? null },
  });

  return NextResponse.json({ ok: true, refund_ref: result.refund_ref, status: result.status });
}
