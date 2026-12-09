import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { createSettlement } from "@/lib/settlement-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const result = await createSettlement({
    adminId: admin.id,
    managerId: String(body.manager_id ?? ""),
    periodStart: String(body.period_start ?? ""),
    periodEnd: String(body.period_end ?? ""),
    notes: typeof body.notes === "string" ? body.notes : null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ ok: true, settlement_ref: result.settlementRef, total_minor: result.totalMinor });
}
