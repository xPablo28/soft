import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { uniqueSlug } from "@/lib/hostel-write";
import { parseHostelBody } from "@/lib/hostel-body";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to create a listing." }, { status: 401 });
  if (user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });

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

  const slug = await uniqueSlug(value.name);
  const inserted = await queryOne<{ id: string }>(
    `insert into hostels (manager_id, campus_id, name, slug, description, address, area, city, latitude, longitude,
                          distance_from_campus_km, security_information, facilities, house_rules, check_in_information, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'draft') returning id`,
    [
      user.id,
      value.campus_id,
      value.name,
      slug,
      value.description,
      value.address,
      value.area,
      value.city,
      value.latitude,
      value.longitude,
      value.distance_from_campus_km,
      value.security_information,
      value.facilities,
      value.house_rules,
      value.check_in_information,
    ],
  );

  await writeAudit({
    action: "hostel.created",
    actorId: user.id,
    actorRole: "manager",
    entityType: "hostel",
    entityId: inserted?.id ?? null,
    detail: { name: value.name },
  });

  return NextResponse.json({ ok: true, hostel_id: inserted?.id });
}
