import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { activeProvider, finalisePayment } from "@/lib/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Explicit verification endpoint for payment status polling on a receipt page.
 * Same rule as everywhere else: the provider is asked directly.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const reference = String(body.reference ?? "").trim();
  if (!reference) return NextResponse.json({ error: "Missing reference." }, { status: 400 });

  const payment = await queryOne<{
    id: string;
    provider: string;
    provider_reference: string | null;
    status: string;
    amount_minor: string;
  }>(
    "select id, provider, provider_reference, status, amount_minor::text from payments where transaction_ref = $1",
    [reference],
  );
  if (!payment) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (payment.provider === "demo") {
    return NextResponse.json({ status: payment.status === "demo" ? "demo" : "pending", paid: false });
  }
  if (payment.status === "paid") return NextResponse.json({ status: "paid" });
  if (payment.provider === "sandbox" && activeProvider() !== "sandbox") {
    return NextResponse.json({ error: "Sandbox payments are disabled." }, { status: 409 });
  }
  if (!payment.provider_reference) return NextResponse.json({ status: "pending" });

  const { verifyWithProvider } = await import("@/lib/payments");
  const verified = await verifyWithProvider(payment.provider as "paystack" | "sandbox", payment.provider_reference);
  await finalisePayment(payment.id, verified, { event: "verify.poll" });
  return NextResponse.json({ status: verified.status });
}
