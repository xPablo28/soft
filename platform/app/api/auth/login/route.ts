import { NextResponse } from "next/server";
import { signIn, dashboardPath } from "@/lib/auth";
import { emailProblem } from "@/lib/forms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");
  const staffOnly = body.staff === true;

  if (emailProblem(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!password) return NextResponse.json({ error: "Enter your password." }, { status: 400 });

  const result = await signIn(email, password, {
    staffOnly,
    userAgent: request.headers.get("user-agent"),
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 401 });
  return NextResponse.json({
    ok: true,
    passwordChangeRequired: result.passwordChangeRequired,
    redirect: result.passwordChangeRequired ? "/change-password" : dashboardPath(result.user.role),
  });
}
