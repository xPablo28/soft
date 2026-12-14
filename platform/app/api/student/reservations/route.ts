import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The student's own reservations. Deliberately omits the internal revenue split
 * and the manager compensation: students only ever see what they paid.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  if (user.role !== "student" && user.role !== "admin") {
    return NextResponse.json({ error: "Student accounts only." }, { status: 403 });
  }

  const reservations = await query<{
    id: string; reservation_ref: string; status: string; package_code: string; package_days: number;
    amount_minor: string; start_date: string; expiry_date: string; manager_confirmation: string;
    allocation_type: string | null; allocated_room_number: string | null; extension_count: number;
    hostel_name: string; hostel_area: string; category_name: string; created_at: string;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.package_days, r.amount_minor::text,
            r.start_date::text, r.expiry_date::text, r.manager_confirmation, r.allocation_type,
            r.allocated_room_number, r.extension_count, h.name as hostel_name, h.area as hostel_area,
            rc.name as category_name, r.created_at
       from reservations r
       join hostels h on h.id = r.hostel_id
       join room_categories rc on rc.id = r.room_category_id
      where r.student_id = $1
      order by r.created_at desc`,
    [user.id],
  );

  return NextResponse.json({ reservations });
}
