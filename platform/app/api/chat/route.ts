import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { query, queryOne } from "@/lib/db";
import { screenContactDetails } from "@/lib/contact-guard";
import { getConversation, SUPPORT_LINE } from "@/lib/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "hg_chat";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Live chat with the support desk.
 *
 * Anyone can write, signed in or not: the session is an opaque random key in an
 * httpOnly cookie, so a visitor is a conversation and nothing more. Messages are
 * screened for phone numbers and other contact details before they are stored,
 * and the reply comes back on the same cookie, which is what the widget polls.
 */

async function sessionKey(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
  const key = randomUUID();
  jar.set(COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return key;
}

async function ensureSession(key: string, visitorName?: string | null) {
  const existing = await queryOne<{ id: string; status: string }>(
    "select id, status from chat_sessions where session_key = $1",
    [key],
  );
  if (existing) {
    if (visitorName) {
      await query("update chat_sessions set visitor_name = coalesce(visitor_name, $2) where id = $1", [
        existing.id,
        visitorName.slice(0, 80),
      ]);
    }
    return existing;
  }
  return queryOne<{ id: string; status: string }>(
    `insert into chat_sessions (session_key, visitor_name) values ($1, $2)
     on conflict (session_key) do update set session_key = excluded.session_key
     returning id, status`,
    [key, visitorName?.slice(0, 80) ?? null],
  );
}

export async function GET() {
  const jar = await cookies();
  const key = jar.get(COOKIE)?.value;
  if (!key) {
    // No conversation yet: hand back the opening line without creating a row,
    // so merely opening the widget does not seed the database.
    return NextResponse.json({
      messages: [{ id: "welcome", sender: "staff", body: SUPPORT_LINE.greeting, created_at: new Date().toISOString() }],
      status: "new",
      line: { phone: SUPPORT_LINE.phone, hours: SUPPORT_LINE.hours, whatsapp: SUPPORT_LINE.whatsapp },
    });
  }
  const conversation = await getConversation(key);
  return NextResponse.json({
    ...conversation,
    line: { phone: SUPPORT_LINE.phone, hours: SUPPORT_LINE.hours, whatsapp: SUPPORT_LINE.whatsapp },
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const text = String(body.body ?? "").trim();
  if (text.length < 2) return NextResponse.json({ error: "Write a message." }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "Keep messages under 2000 characters." }, { status: 400 });

  const contact = screenContactDetails(text);
  if (contact) {
    return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });
  }

  const key = await sessionKey();
  const visitorName = typeof body.name === "string" ? body.name.trim() : null;
  const session = await ensureSession(key, visitorName || null);
  if (!session) return NextResponse.json({ error: "Could not start the conversation." }, { status: 500 });
  if (session.status === "closed") {
    return NextResponse.json(
      { error: "This conversation has been closed. Start a new one, or use the support centre for a recorded case." },
      { status: 409 },
    );
  }

  await query(
    "insert into chat_messages (session_id, sender, author_name, body) values ($1, 'visitor', $2, $3)",
    [session.id, visitorName?.slice(0, 80) ?? null, text.slice(0, 2000)],
  );
  await query("update chat_sessions set last_message_at = now() where id = $1", [session.id]);

  const conversation = await getConversation(key);
  return NextResponse.json({
    ...conversation,
    line: { phone: SUPPORT_LINE.phone, hours: SUPPORT_LINE.hours, whatsapp: SUPPORT_LINE.whatsapp },
  });
}
