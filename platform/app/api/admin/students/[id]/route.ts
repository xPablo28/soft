import { NextResponse } from "next/server";
import { currentUser, revokeSessions } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Administrator-only account action for students, managers and ambassadors.
 * Suspension blocks sign-in and revokes live sessions; nothing is deleted.
 * Administrators and support agents cannot be suspended from this endpoint.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await currentUser();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : null;
  if (!["suspend", "reinstate"].includes(action)) {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }
  if (action === "suspend" && (!reason || reason.length < 10)) {
    return NextResponse.json({ error: "Give a short reason for the suspension." }, { status: 400 });
  }
  if (id === actor.id) {
    return NextResponse.json({ error: "You cannot change your own account status." }, { status: 409 });
  }

  const target = await queryOne<{ id: string; role: string; status: string; email: string }>(
    "select id, role, status, email from users where id = $1",
    [id],
  );
  if (!target) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (!["student", "manager", "ambassador"].includes(target.role)) {
    return NextResponse.json({ error: "Only student, manager and ambassador accounts can be actioned here." }, { status: 409 });
  }

  const next = action === "suspend" ? "suspended" : "active";
  if (target.status === next) {
    return NextResponse.json({ error: `This account is already ${next}.` }, { status: 409 });
  }
  await query("update users set status = $2, updated_at = now() where id = $1", [target.id, next]);
  if (next === "suspended") {
    await revokeSessions(target.id);
  }

  await writeAudit({
    action: `account.${action}`,
    actorId: actor.id,
    actorRole: "admin",
    entityType: "user",
    entityId: target.id,
    detail: { role: target.role, email: target.email, reason },
  });

  return NextResponse.json({ ok: true, status: next });
}
