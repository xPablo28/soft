import { NextResponse } from "next/server";
import { currentUser, isStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS = new Set(["approve", "reject", "suspend", "reinstate"]);

/** Staff moderation of a hostel listing. Approving is what makes it public. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || !isStaff(user)) {
    return NextResponse.json({ error: "Staff accounts only." }, { status: 403 });
  }
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : null;
  if (!ACTIONS.has(action)) return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  if (action === "reject" && (!note || note.length < 10)) {
    return NextResponse.json({ error: "Write the reason you are returning the listing." }, { status: 400 });
  }

  const hostel = await queryOne<{
    id: string;
    name: string;
    manager_id: string;
    status: string;
  }>("select id, name, manager_id, status from hostels where id = $1", [id]);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  if (action === "approve") {
    if (!["submitted", "rejected", "draft", "suspended"].includes(hostel.status)) {
      return NextResponse.json({ error: `A ${hostel.status} listing cannot be approved.` }, { status: 409 });
    }
    await query(
      "update hostels set status = 'approved', archived_at = null, verification_notes = $2, reviewed_at = now(), reviewed_by = $3, updated_at = now() where id = $1",
      [hostel.id, note, user.id],
    );
    await notify({
      userId: hostel.manager_id,
      type: "hostel_approved",
      title: "Your hostel listing is live",
      body: `${hostel.name} has been verified and is now visible to students.${note ? ` Reviewer note: ${note}` : ""}`,
      link: `/manager/hostels/${hostel.id}`,
    });
  } else if (action === "reject") {
    if (hostel.status !== "submitted") {
      return NextResponse.json({ error: "Only a submitted listing can be returned to the manager." }, { status: 409 });
    }
    await query(
      "update hostels set status = 'rejected', verification_notes = $2, reviewed_at = now(), reviewed_by = $3, updated_at = now() where id = $1",
      [hostel.id, note, user.id],
    );
    await notify({
      userId: hostel.manager_id,
      type: "hostel_rejected",
      title: "Your listing needs changes",
      body: `${hostel.name} was not approved yet: ${note}. Update the listing and submit it again.`,
      link: `/manager/hostels/${hostel.id}`,
    });
  } else if (action === "suspend") {
    if (hostel.status !== "approved") {
      return NextResponse.json({ error: "Only an approved listing can be suspended." }, { status: 409 });
    }
    await query(
      "update hostels set status = 'suspended', verification_notes = $2, updated_at = now() where id = $1",
      [hostel.id, note],
    );
    await notify({
      userId: hostel.manager_id,
      type: "hostel_suspended",
      title: "Your listing has been suspended",
      body: `${hostel.name} is no longer visible to students.${note ? ` Reason: ${note}` : ""} Contact support for details.`,
      link: `/manager/hostels/${hostel.id}`,
    });
  } else {
    if (hostel.status !== "suspended") {
      return NextResponse.json({ error: "Only a suspended listing can be restored." }, { status: 409 });
    }
    await query(
      "update hostels set status = 'approved', archived_at = null, verification_notes = $2, updated_at = now() where id = $1",
      [hostel.id, note],
    );
    await notify({
      userId: hostel.manager_id,
      type: "hostel_reinstated",
      title: "Your listing is live again",
      body: `${hostel.name} has been restored and is visible to students.`,
      link: `/manager/hostels/${hostel.id}`,
    });
  }

  await writeAudit({
    action: `hostel.${action}`,
    actorId: user.id,
    actorRole: user.role,
    entityType: "hostel",
    entityId: hostel.id,
    detail: { previous_status: hostel.status, note },
  });

  return NextResponse.json({ ok: true });
}
