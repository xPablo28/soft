import { NextResponse } from "next/server";
import { currentUser, isStaff } from "@/lib/auth";
import { query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Staff view of reservations. Support agents receive the operational fields
 * only; the internal revenue split and manager compensation are administrator
 * data and are removed for support accounts.
 */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "Staff accounts only." }, { status: 403 });
  const url = new URL(request.url);
  const status = url.searchParams.get("status");

  const rows = await query<Record<string, unknown>>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.start_date::text, r.expiry_date::text,
            r.amount_minor::text, r.platform_share_minor::text, r.manager_compensation_minor::text,
            r.compensation_status, r.manager_confirmation, r.allocation_type, r.allocated_room_number,
            r.extension_count, r.created_at, h.name as hostel_name,
            su.full_name as student_name, sp.student_ref, mu.full_name as manager_name
       from reservations r
       join hostels h on h.id = r.hostel_id
       join users su on su.id = r.student_id
       join users mu on mu.id = h.manager_id
       left join student_profiles sp on sp.user_id = r.student_id
      where ($1::text is null or r.status = $1::text)
      order by case when r.status = 'rejected' then 0 when r.status = 'awaiting_manager' then 1 else 2 end,
               r.created_at desc
      limit 200`,
    [status],
  );

  const isAdmin = user.role === "admin";
  const reservations = rows.map((row) => {
    const base = {
      id: row.id,
      reservation_ref: row.reservation_ref,
      status: row.status,
      package_code: row.package_code,
      start_date: row.start_date,
      expiry_date: row.expiry_date,
      amount_minor: row.amount_minor,
      manager_confirmation: row.manager_confirmation,
      allocation_type: row.allocation_type,
      allocated_room_number: row.allocated_room_number,
      extension_count: row.extension_count,
      created_at: row.created_at,
      hostel_name: row.hostel_name,
      student_name: row.student_name,
      student_ref: row.student_ref,
      manager_name: row.manager_name,
    };
    return isAdmin
      ? {
          ...base,
          platform_share_minor: row.platform_share_minor,
          manager_compensation_minor: row.manager_compensation_minor,
          compensation_status: row.compensation_status,
        }
      : base;
  });

  return NextResponse.json({ reservations });
}
