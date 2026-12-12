import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { startThread } from "@/lib/messages";
import { screenContactDetails } from "@/lib/contact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to send messages." }, { status: 401 });
  if (!["student", "manager", "support", "admin"].includes(user.role)) {
    return NextResponse.json({ error: "Messaging is not available for this account type." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const subject = String(body.subject ?? "").trim();
  const messageBody = String(body.body ?? "").trim();
  if (subject.length < 3) return NextResponse.json({ error: "Enter a subject." }, { status: 400 });
  if (messageBody.length < 5) return NextResponse.json({ error: "Write a message." }, { status: 400 });

  const contact = screenContactDetails(`${subject}\n${messageBody}`);
  if (contact) return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });

  const result = await startThread({
    userId: user.id,
    role: user.role,
    subject,
    body: messageBody,
    bookingId: typeof body.booking_id === "string" ? body.booking_id : null,
    reservationId: typeof body.reservation_id === "string" ? body.reservation_id : null,
    hostelId: typeof body.hostel_id === "string" ? body.hostel_id : null,
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 403 });
  return NextResponse.json({ ok: true, thread_id: result.id });
}
