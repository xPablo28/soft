import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in account, or 401. Used by the mobile client and the e2e suite. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({
    user: {
      id: user.id,
      role: user.role,
      full_name: user.full_name,
      email: user.email,
      student_ref: user.student_ref,
      manager_ref: user.manager_ref,
      ambassador_ref: user.ambassador_ref,
    },
  });
}
