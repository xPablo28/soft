import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { finalisePayment, verifyPaystackSignature } from "@/lib/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PaystackEvent = {
  event?: string;
  data?: {
    reference?: string;
    status?: string;
    amount?: number;
    channel?: string;
    paid_at?: string;
    currency?: string;
    id?: number;
  };
};

/**
 * POST /api/payments/webhook/paystack
 *
 * The signature is checked against the raw body with HMAC-SHA512 before
 * anything is read. Events are stored, then fulfilment is applied once; a
 * repeated webhook is a no-op. A 200 response tells Paystack to stop retrying.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  let event: PaystackEvent = {};
  try {
    event = JSON.parse(raw) as PaystackEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const valid = verifyPaystackSignature(raw, signature);
  const reference = event.data?.reference ?? null;

  const payment = reference
    ? await queryOne<{ id: string; status: string }>("select id, status from payments where transaction_ref = $1 and provider = 'paystack'", [
        reference,
      ])
    : null;

  await query(
    `insert into payment_events (payment_id, provider, event_type, provider_reference, payload, signature_valid, processed, note)
     values ($1, 'paystack', $2, $3, $4, $5, false, $6)`,
    [
      payment?.id ?? null,
      event.event ?? "unknown",
      reference,
      JSON.stringify(event),
      valid,
      valid ? null : "Signature check failed. Event stored for investigation; no state changed.",
    ],
  );

  if (!valid) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }
  if (!payment || !reference) {
    return NextResponse.json({ received: true, matched: false });
  }

  if (event.event === "charge.success" && event.data?.status === "success") {
    const result = await finalisePayment(
      payment.id,
      {
        status: "paid",
        amountMinor: event.data.amount ?? 0,
        providerReference: reference,
        channel: event.data.channel ?? null,
        paidAt: event.data.paid_at ?? null,
        raw: event,
      },
      { event: "webhook.charge.success", payload: event, signatureValid: true },
    );
    return NextResponse.json({ received: true, applied: result.applied });
  }

  if (event.event === "charge.failed") {
    await finalisePayment(
      payment.id,
      {
        status: "failed",
        amountMinor: event.data?.amount ?? 0,
        providerReference: reference,
        channel: event.data?.channel ?? null,
        paidAt: null,
        raw: event,
      },
      { event: "webhook.charge.failed", payload: event, signatureValid: true },
    );
    return NextResponse.json({ received: true });
  }

  return NextResponse.json({ received: true, ignored: event.event ?? "unknown" });
}
