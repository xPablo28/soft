import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { inviteAmbassador } from "@/lib/ambassadors";
import { hashPassword } from "@/lib/password";
import { writeAudit } from "@/lib/audit";
import { normalisePhone } from "@/lib/forms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Administrator invites an ambassador. Returns a one-time password shown once. */
export async function POST(request: Request) {
  const admin = await currentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const temporaryPassword = generatePassword();
  const result = await inviteAmbassador({
    adminId: admin.id,
    email: String(body.email ?? ""),
    fullName: String(body.full_name ?? ""),
    phone: body.phone ? normalisePhone(String(body.phone)) : null,
    universityId: String(body.university_id ?? ""),
    passwordHash: await hashPassword(temporaryPassword),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });

  await writeAudit({
    action: "ambassador.invited",
    actorId: admin.id,
    actorRole: "admin",
    entityType: "ambassador",
    entityId: result.user_id,
    detail: { ambassador_ref: result.ambassador_ref },
  });

  return NextResponse.json({
    ok: true,
    ambassador_ref: result.ambassador_ref,
    temporary_password: temporaryPassword,
  });
}

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}
