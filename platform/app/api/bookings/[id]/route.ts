import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { formatBooking } from "@/lib/booking-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A student's own booking, or the manager who owns the hostel. Support may read it. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const { id } = await context.params;

  const booking = await queryOne<Record<string, unknown>>(
    `select b.*, h.manager_id, h.name as hostel_name, rc.name as category_name,
            p.transaction_ref, p.status as payment_status, p.channel as payment_channel
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       left join payments p on p.id = b.payment_id
      where b.id = $1`,
    [id],
  );
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

  const isOwner = booking.student_id === user.id;
  const isManager = booking.manager_id === user.id;
  const isStaff = user.role === "admin" || user.role === "support";
  if (!isOwner && !isManager && !isStaff) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  return NextResponse.json({ booking: formatBooking(booking, { includeManagerPayout: isManager || isStaff }) });
}
