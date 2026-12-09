import { NextResponse } from "next/server";
import { registerUser, createSession, currentUser } from "@/lib/auth";
import { emailProblem, nameProblem, normalisePhone, passwordProblem } from "@/lib/forms";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";
import { recordReferral } from "@/lib/ambassadors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLIC_ROLES = new Set(["student", "manager"]);

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const role = String(body.role ?? "student");
  if (!PUBLIC_ROLES.has(role)) {
    return NextResponse.json({ error: "Choose how you want to use the platform." }, { status: 400 });
  }

  const fullName = String(body.full_name ?? "").trim();
  const email = String(body.email ?? "").trim();
  const phoneInput = String(body.phone ?? "").trim();
  const password = String(body.password ?? "");

  const problem =
    nameProblem(fullName) ??
    emailProblem(email) ??
    (normalisePhone(phoneInput) ? null : "Enter a Ghana mobile number, for example 024 123 4567.") ??
    passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const referralCode = String(body.referral_code ?? "").trim().toUpperCase();

  const result = await registerUser({
    role: role as "student" | "manager",
    fullName,
    email,
    phone: normalisePhone(phoneInput) as string,
    password,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });

  // Referral attribution happens at sign-up and is locked to one ambassador.
  // recordReferral rejects invalid codes, a second attribution and self-referral.
  let referralAttributed = false;
  if (role === "student" && referralCode) {
    const referral = await recordReferral({
      code: referralCode,
      studentId: result.userId,
      studentEmail: email,
      studentPhone: normalisePhone(phoneInput),
    });
    referralAttributed = referral.attributed;
  }
  if (referralCode && !referralAttributed) {
    await writeAudit({
      action: "referral.rejected",
      actorId: result.userId,
      actorRole: "student",
      entityType: "user",
      entityId: result.userId,
      detail: { code_submitted: referralCode },
    });
  }

  await notify({
    userId: result.userId,
    type: "account",
    title: "Welcome to Hostel Ghana",
    body:
      role === "student"
        ? "Complete your academic profile so we can show hostels near your universities."
        : "Add your first hostel and submit it for verification.",
    link: role === "student" ? "/student/profile" : "/manager/hostels/new",
  });

  await createSession(result.userId, request.headers.get("user-agent"));
  const user = await currentUser();

  return NextResponse.json({
    ok: true,
    redirect: role === "student" ? "/student/profile" : "/manager",
    role: user?.role ?? role,
  });
}
