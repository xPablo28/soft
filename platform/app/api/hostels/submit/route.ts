import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { ownedHostel, auditHostel } from "@/lib/hostel-write";
import { notifyMany } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A manager submits a listing for verification. Minimum facts are enforced. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const hostel = await ownedHostel(String(body.hostel_id ?? ""), user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });
  if (!["draft", "rejected", "submitted"].includes(hostel.status)) {
    return NextResponse.json({ error: `This listing is ${hostel.status} and cannot be resubmitted.` }, { status: 409 });
  }

  const photos = await queryOne<{ count: string }>(
    "select count(*)::text as count from hostel_photos where hostel_id = $1",
    [hostel.id],
  );
  if (Number(photos?.count ?? 0) < 1) {
    return NextResponse.json({ error: "Add at least one photograph before submitting for verification." }, { status: 400 });
  }
  const categories = await queryOne<{ count: string }>(
    "select count(*)::text as count from room_categories where hostel_id = $1 and available_rooms > 0",
    [hostel.id],
  );
  if (Number(categories?.count ?? 0) < 1) {
    return NextResponse.json({ error: "Add at least one room category with available rooms." }, { status: 400 });
  }

  await query("update hostels set status = 'submitted', updated_at = now() where id = $1", [hostel.id]);

  const admins = await query<{ id: string }>("select id from users where role = 'admin' and status = 'active'");
  await notifyMany(
    admins.map((admin) => ({
      userId: admin.id,
      type: "hostel_submitted",
      title: "Hostel listing awaiting verification",
      body: `${hostel.name} in ${hostel.area} was submitted by a manager.`,
      link: `/admin/hostels/${hostel.id}`,
    })),
  );
  await auditHostel("hostel.submitted", user.id, hostel.id);
  return NextResponse.json({ ok: true });
}
