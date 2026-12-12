import { NextResponse } from "next/server";
import { currentUser, isStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { screenContactDetails } from "@/lib/contact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Staff reply to a live-chat conversation, or close it.
 *
 * The widget polls as the visitor, so a reply written here appears on their
 * screen within a few seconds without them holding an account.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "Staff only." }, { status: 403 });

  const { id } = await context.params;
  const session = await queryOne<{ id: string; status: string }>(
    "select id, status from chat_sessions where id = $1",
    [id],
  );
  if (!session) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const action = String(body.action ?? "reply");

  if (action === "close") {
    await query("update chat_sessions set status = 'closed', last_message_at = now() where id = $1", [session.id]);
    return NextResponse.json({ ok: true, status: "closed" });
  }
  if (action === "reopen") {
    await query("update chat_sessions set status = 'open', last_message_at = now() where id = $1", [session.id]);
    return NextResponse.json({ ok: true, status: "open" });
  }

  const message = String(body.message ?? "").trim();
  if (message.length < 2) return NextResponse.json({ error: "Write a reply." }, { status: 400 });
  if (message.length > 2000) return NextResponse.json({ error: "Keep replies under 2000 characters." }, { status: 400 });

  const contact = screenContactDetails(message);
  if (contact) {
    return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });
  }

  await query(
    "insert into chat_messages (session_id, sender, author_id, author_name, body) values ($1, 'staff', $2, $3, $4)",
    [session.id, user.id, user.full_name ?? "Support", message.slice(0, 2000)],
  );
  await query("update chat_sessions set last_message_at = now(), status = 'open' where id = $1", [session.id]);
  return NextResponse.json({ ok: true });
}
