import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { settlementTotals, settlementsForManager, unsettledBookings } from "@/lib/settlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A manager's own accommodation settlements and the balance awaiting settlement. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  if (user.role !== "manager") {
    return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  }
  const [settlements, totals, unsettled] = await Promise.all([
    settlementsForManager(user.id),
    settlementTotals(user.id),
    unsettledBookings(user.id),
  ]);
  return NextResponse.json({
    settlements: settlements.map((settlement) => ({
      id: settlement.id,
      settlement_ref: settlement.settlement_ref,
      period_start: settlement.period_start,
      period_end: settlement.period_end,
      gross_minor: settlement.gross_minor,
      commission_minor: settlement.commission_minor,
      net_minor: settlement.net_minor,
      status: settlement.status,
      paid_at: settlement.paid_at,
      payment_reference: settlement.payment_reference,
      booking_count: Number(settlement.booking_count),
    })),
    totals: {
      gross_minor: totals.gross,
      commission_minor: totals.commission,
      net_minor: totals.net,
      settled_minor: totals.settledNet,
      pending_minor: totals.pendingNet,
    },
    pending_bookings: unsettled.map((booking) => ({
      booking_id: booking.booking_id,
      booking_ref: booking.booking_ref,
      stay_start: booking.accommodation_start,
      gross_minor: Number(booking.gross_minor),
      commission_minor: Number(booking.commission_minor),
      net_minor: Number(booking.net_minor),
    })),
  });
}
