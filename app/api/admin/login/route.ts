import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { countAdminUsers, signIn, SESSION_COOKIE, audit } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 6;
const LOCK_MINUTES = 15;

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "local";
}

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "Enter your email address and password." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json({ ok: false, error: "Enter your email address and password." }, { status: 400 });
  }

  try {
    if ((await countAdminUsers()) === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "No administrator account exists yet. Create one on the server with: npm run admin:create",
        },
        { status: 503 },
      );
    }

    const db = await getDb();
    const bucket = `login:${email}:${clientIp(request)}`;
    const throttled = await db.query<{ locked_until: Date | null; attempts: number; window_start: Date }>(
      "select locked_until, attempts, window_start from auth_throttle where bucket = $1",
      [bucket],
    );
    const state = throttled.rows[0];
    if (state?.locked_until && new Date(state.locked_until).getTime() > Date.now()) {
      return NextResponse.json(
        { ok: false, error: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` },
        { status: 429 },
      );
    }

    const result = await signIn(email, password);
    if (!result.ok) {
      const attempts = (state && new Date(state.window_start).getTime() > Date.now() - LOCK_MINUTES * 60_000 ? state.attempts : 0) + 1;
      const lockedUntil = attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null;
      await db.query(
        `insert into auth_throttle (bucket, attempts, window_start, locked_until)
         values ($1, $2, now(), $3)
         on conflict (bucket) do update set attempts = $2, window_start = now(), locked_until = $3`,
        [bucket, attempts, lockedUntil],
      );
      await audit(null, email, "auth.sign_in_failed", { ip: clientIp(request) });
      return NextResponse.json({ ok: false, error: result.error }, { status: 401 });
    }

    await db.query("delete from auth_throttle where bucket = $1", [bucket]);
    const response = NextResponse.json({ ok: true, email: result.user.email, role: result.user.role });
    response.cookies.set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
      path: "/",
      expires: result.expiresAt,
    });
    return response;
  } catch (error) {
    console.error("[auth] sign-in failed", error);
    return NextResponse.json({ ok: false, error: "Sign-in is temporarily unavailable. Try again shortly." }, { status: 500 });
  }
}
