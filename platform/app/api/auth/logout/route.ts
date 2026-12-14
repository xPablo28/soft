import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await destroySession();
  const url = new URL(request.url);
  return NextResponse.json({ ok: true, redirect: url.searchParams.get("staff") === "1" ? "/admin-login" : "/" });
}
