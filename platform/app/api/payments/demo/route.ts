import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { settleDemoCheckout } from "@/lib/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Authenticated presentation-only checkout. It cannot settle a real payment. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to run the presentation demo." }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Student accounts only." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const paymentId = typeof body.payment_id === "string" ? body.payment_id : "";
  const outcome = body.outcome === "failed" ? "failed" : body.outcome === "success" ? "success" : null;
  if (!/^[0-9a-f-]{36}$/i.test(paymentId) || !outcome) {
    return NextResponse.json({ error: "Choose a valid demo checkout outcome." }, { status: 400 });
  }

  try {
    const result = await settleDemoCheckout(paymentId, user.id, outcome);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The demo checkout could not be completed." },
      { status: 409 },
    );
  }
}
