import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The student's own payment history. Provider references are included for support. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  if (user.role !== "student" && user.role !== "admin") {
    return NextResponse.json({ error: "Student accounts only." }, { status: 403 });
  }

  const transactions = await query<{
    id: string; transaction_ref: string; purpose: string; status: string; amount_minor: string;
    channel: string | null; paid_at: string | null; created_at: string; provider: string;
    booking_id: string | null; booking_ref: string | null; reservation_id: string | null;
    reservation_ref: string | null;
  }>(
    `select p.id, p.transaction_ref, p.purpose, p.status, p.amount_minor::text, p.channel, p.paid_at,
            p.created_at, p.provider, p.booking_id, b.booking_ref, p.reservation_id, r.reservation_ref
       from payments p
       left join bookings b on b.id = p.booking_id
       left join reservations r on r.id = p.reservation_id
      where p.student_id = $1
      order by p.created_at desc`,
    [user.id],
  );

  return NextResponse.json({ transactions });
}
