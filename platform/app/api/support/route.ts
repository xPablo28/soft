import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { createTicket } from "@/lib/support";
import { screenContactDetails } from "@/lib/contact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATEGORIES = new Set(["booking", "payment", "hostel", "reservation", "refund", "account", "other"]);

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to open a support case." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const category = String(body.category ?? "other");
  if (!CATEGORIES.has(category)) return NextResponse.json({ error: "Choose a valid category." }, { status: 400 });

  const subject = String(body.subject ?? "").trim();
  const description = String(body.description ?? "").trim();
  if (subject.length < 4) return NextResponse.json({ error: "Enter a subject for your case." }, { status: 400 });
  if (description.length < 20) {
    return NextResponse.json({ error: "Describe the problem in at least a sentence." }, { status: 400 });
  }

  const contact = screenContactDetails(`${subject}\n${description}`);
  if (contact) return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });

  const result = await createTicket({
    userId: user.id,
    role: user.role,
    category,
    subject,
    description,
    bookingId: typeof body.booking_id === "string" ? body.booking_id : null,
    reservationId: typeof body.reservation_id === "string" ? body.reservation_id : null,
  });

  return NextResponse.json({ ok: true, ticket_id: result.id, ticket_ref: result.ticketRef });
}
