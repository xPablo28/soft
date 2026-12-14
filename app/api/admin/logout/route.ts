import { NextResponse } from "next/server";
import { getSession, signOut, audit } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getSession();
  await signOut();
  if (session) await audit(session.user.id, session.user.email, "auth.sign_out", {});
  return NextResponse.json({ ok: true });
}
