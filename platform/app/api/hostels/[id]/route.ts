import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { ownedHostel, auditHostel } from "@/lib/hostel-write";
import { parseHostelBody } from "@/lib/hostel-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") {
    return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  }
  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = parseHostelBody(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const value = parsed.value;

  if (value.campus_id) {
    const campus = await queryOne("select 1 from campuses where id = $1 and is_active", [value.campus_id]);
    if (!campus) return NextResponse.json({ error: "Choose a valid campus." }, { status: 400 });
  }

  await query(
    `update hostels set name = $2, description = $3, area = $4, city = $5, address = $6, campus_id = $7,
            latitude = $8, longitude = $9, distance_from_campus_km = $10, security_information = $11,
            facilities = $12, house_rules = $13, check_in_information = $14, updated_at = now()
      where id = $1 and manager_id = $15`,
    [
      id,
      value.name,
      value.description,
      value.area,
      value.city,
      value.address,
      value.campus_id,
      value.latitude,
      value.longitude,
      value.distance_from_campus_km,
      value.security_information,
      value.facilities,
      value.house_rules,
      value.check_in_information,
      user.id,
    ],
  );
  // An approved listing that changes is re-checked by staff before it stays public.
  if (hostel.status === "approved") {
    await query("update hostels set status = 'submitted', reviewed_at = null, updated_at = now() where id = $1", [id]);
  }
  await auditHostel("hostel.updated", user.id, id);
  return NextResponse.json({ ok: true, hostel_id: id });
}
