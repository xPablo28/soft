import { NextResponse } from "next/server";
import { hashIp, pendingPasswordChangeUser, requestIp, dashboardPath } from "@/lib/auth";
import { transaction } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await pendingPasswordChangeUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Sign in with the temporary administrator password first." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const newPassword = String(body.newPassword ?? "");
  const confirmPassword = String(body.confirmPassword ?? "");
  if (newPassword !== confirmPassword) {
    return NextResponse.json({ error: "The passwords do not match." }, { status: 400 });
  }

  const problem = passwordProblem(newPassword);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const passwordHash = await hashPassword(newPassword);
  const ipHash = hashIp(await requestIp());
  const updated = await transaction(async (tx) => {
    const locked = await tx.query<{ id: string }>(
      `select id from users
        where id = $1 and role = 'admin' and status = 'active' and must_change_password = true
        for update`,
      [user.id],
    );
    if (locked.rows.length === 0) return false;

    await tx.query(
      `update users
          set password_hash = $2, must_change_password = false, updated_at = now()
        where id = $1`,
      [user.id, passwordHash],
    );
    await tx.query(
      `insert into audit_logs (actor_id, actor_role, action, entity_type, entity_id, detail, ip_hash)
       values ($1, 'admin', 'admin.password_changed', 'user', $4, $2::jsonb, $3)`,
      [user.id, JSON.stringify({ method: "forced_first_login" }), ipHash, user.id],
    );
    return true;
  });

  if (!updated) {
    return NextResponse.json({ error: "Password setup is already complete. Sign in again." }, { status: 409 });
  }

  return NextResponse.json({ ok: true, redirect: dashboardPath(user.role) });
}
