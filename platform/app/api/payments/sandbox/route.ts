import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { activeProvider, finalisePayment, verifyWithProvider } from "@/lib/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local test provider. Only available when PAYMENTS_SANDBOX=1 and no Paystack
 * secret key is configured. It writes a payment_events row marked as sandbox so
 * test records are always distinguishable from real provider events.
 */
export async function POST(request: Request) {
  if (process.env.PAYMENTS_SANDBOX !== "1" || activeProvider() !== "sandbox") {
    return NextResponse.json({ error: "Sandbox payments are not enabled." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const outcome = body.outcome === "failed" ? "failed" : "success";
  const payment = await queryOne<{
    id: string;
    provider: string;
    provider_reference: string | null;
    amount_minor: string;
    status: string;
    booking_id: string | null;
    reservation_id: string | null;
    purpose: string;
  }>(
    "select id, provider, provider_reference, amount_minor::text, status, booking_id, reservation_id, purpose from payments where id = $1",
    [String(body.payment_id ?? "")],
  );
  if (!payment || payment.provider !== "sandbox") {
    return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  }
  if (payment.status === "paid") {
    return NextResponse.json({ ok: true, redirect: redirectFor(payment) });
  }

  if (outcome === "failed") {
    await query(
      `update payments set status = 'failed', failure_reason = 'Sandbox: payment declined', updated_at = now() where id = $1`,
      [payment.id],
    );
    const { abandonPendingPayment } = await import("@/lib/fulfilment");
    await abandonPendingPayment(payment.id);
    return NextResponse.json({ ok: true, redirect: "/pay/return?reference=" });
  }

  // Record the sandbox outcome, then verify it through the same server-side path
  // used for real payments: the browser never marks a payment as paid.
  const verified = await verifyWithProvider("sandbox", payment.provider_reference ?? "sandbox");
  const result = await finalisePayment(payment.id, verified, {
    event: "sandbox.success",
    payload: { sandbox: true },
    signatureValid: true,
  });
  if (!result.applied && verified.status !== "paid") {
    return NextResponse.json({ error: "The test payment could not be completed." }, { status: 409 });
  }

  return NextResponse.json({ ok: true, redirect: redirectFor(payment) });
}

function redirectFor(payment: { purpose: string; reservation_id: string | null; booking_id: string | null }): string {
  if (payment.purpose === "reservation" && payment.reservation_id) return `/student/reservations/${payment.reservation_id}`;
  if (payment.booking_id) return `/student/bookings/${payment.booking_id}`;
  return "/student";
}
