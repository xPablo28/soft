import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { activeProvider, finalisePayment, verifyWithProvider } from "@/lib/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/payments/verify?reference=TXN-2027-000001
 * POST /api/payments/verify { payment_id }      (client polling)
 *
 * Called by the return page. The provider is asked server-to-server; the
 * browser's claim that it paid is ignored. The POST form accepts the internal
 * payment id, which clients receive when they start a checkout.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference")?.trim();
  if (!reference) return NextResponse.json({ error: "Missing payment reference." }, { status: 400 });

  const payment = await queryOne<{
    id: string;
    provider: string;
    provider_reference: string | null;
    status: string;
    purpose: string;
    booking_id: string | null;
    reservation_id: string | null;
  }>(
    "select id, provider, provider_reference, status, purpose, booking_id, reservation_id from payments where transaction_ref = $1",
    [reference],
  );
  if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });

  if (payment.provider === "demo") {
    return NextResponse.json({
      ok: payment.status === "demo",
      status: payment.status === "demo" ? "demo" : "pending",
      purpose: payment.purpose,
      booking_id: payment.booking_id,
      reservation_id: payment.reservation_id,
      paid: false,
    });
  }
  if (payment.status === "paid") {
    return NextResponse.json({ ok: true, status: "paid", purpose: payment.purpose, booking_id: payment.booking_id, reservation_id: payment.reservation_id });
  }
  if (!payment.provider_reference) {
    return NextResponse.json({ ok: false, status: "pending", error: "This payment was not initialised with the provider." });
  }

  if (payment.provider === "sandbox" && activeProvider() !== "sandbox") {
    return NextResponse.json({ error: "Sandbox payments are disabled." }, { status: 409 });
  }

  try {
    const verified = await verifyWithProvider(payment.provider as "paystack" | "sandbox", payment.provider_reference);
    const result = await finalisePayment(payment.id, verified, { event: "verify" });
    return NextResponse.json({
      ok: verified.status === "paid",
      status: verified.status,
      applied: result.applied,
      purpose: payment.purpose,
      booking_id: payment.booking_id,
      reservation_id: payment.reservation_id,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, status: "unknown", error: (error as Error).message },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  let reference = typeof body.reference === "string" ? body.reference.trim() : "";
  if (!reference && typeof body.payment_id === "string" && body.payment_id) {
    const payment = await queryOne<{ transaction_ref: string }>(
      "select transaction_ref from payments where id = $1",
      [body.payment_id],
    );
    reference = payment?.transaction_ref ?? "";
  }
  if (!reference) return NextResponse.json({ error: "Missing payment reference." }, { status: 400 });
  const url = new URL(request.url);
  url.searchParams.set("reference", reference);
  return GET(new Request(url, { headers: request.headers }));
}
