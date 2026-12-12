import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { canAccessThread, reply } from "@/lib/messages";
import { screenContactDetails } from "@/lib/contact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ threadId: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to reply." }, { status: 401 });

  const { threadId } = await context.params;
  const thread = await canAccessThread(threadId, user.id, user.role);
  if (!thread) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  if (thread.status === "closed") {
    return NextResponse.json({ error: "This conversation is closed. Open a support case to continue." }, { status: 409 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const messageBody = String(body.body ?? "").trim();
  if (messageBody.length < 2) return NextResponse.json({ error: "Write a message." }, { status: 400 });

  const contact = screenContactDetails(messageBody);
  if (contact) return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });

  await reply(thread.id, user.id, user.role, messageBody);
  return NextResponse.json({ ok: true });
}
