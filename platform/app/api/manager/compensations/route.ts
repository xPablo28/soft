import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { compensationsForManager, payableCompensation } from "@/lib/settlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A manager's own reservation compensation. Never exposes the platform share,
 * never includes another manager's records, and is closed to every other role.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  if (user.role !== "manager") {
    return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  }
  const [compensations, payable] = await Promise.all([
    compensationsForManager(user.id),
    payableCompensation(user.id),
  ]);
  return NextResponse.json({
    compensations: compensations.map((item) => ({
      id: item.id,
      compensation_ref: item.compensation_ref,
      amount_minor: item.amount_minor,
      status: item.status,
      period: item.period,
      reservation_ref: item.reservation_ref,
      hostel_name: item.hostel_name,
      eligible_at: item.eligible_at,
      approved_at: item.approved_at,
      paid_at: item.paid_at,
    })),
    payable_minor: payable,
  });
}
