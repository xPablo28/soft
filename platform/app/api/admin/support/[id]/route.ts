import { NextResponse } from "next/server";
import { currentUser, isStaff } from "@/lib/auth";
import { query, queryOne, transaction } from "@/lib/db";
import { screenContactDetails } from "@/lib/contact-guard";
import { auditTicket } from "@/lib/support";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Staff actions on a support ticket. Every action writes a ticket event and an
 * audit entry. A reply notifies the customer and reopens the case if it was
 * waiting on the customer.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await currentUser();
  if (!staff || !isStaff(staff)) {
    return NextResponse.json({ error: "Staff accounts only." }, { status: 403 });
  }
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = String(body.action ?? "");

  const ticket = await queryOne<{
    id: string; ticket_ref: string; user_id: string; status: string; priority: string; assigned_to: string | null;
  }>("select id, ticket_ref, user_id, status, priority, assigned_to from support_tickets where id = $1", [id]);
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  if (action === "reply") {
    const message = String(body.message ?? "").trim();
    if (message.length < 2) return NextResponse.json({ error: "Write a reply." }, { status: 400 });
    if (message.length > 2000) return NextResponse.json({ error: "Keep replies under 2000 characters." }, { status: 400 });
    const contact = screenContactDetails(message);
    if (contact) return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });

    await transaction(async (tx) => {
      await tx.query(
        "insert into ticket_events (ticket_id, actor_id, event_type, detail) values ($1,$2,'reply',$3)",
        [ticket.id, staff.id, JSON.stringify({ message })],
      );
      const nextStatus = ["awaiting_information"].includes(ticket.status) ? "under_review" : ticket.status;
      await tx.query(
        "update support_tickets set status = $2, assigned_to = coalesce(assigned_to, $3), updated_at = now() where id = $1",
        [ticket.id, nextStatus, staff.id],
      );
      await notify(
        {
          userId: ticket.user_id,
          type: "support_reply",
          title: `Reply to your support case ${ticket.ticket_ref}`,
          body: message.slice(0, 300),
          link: "/student/support",
        },
        tx,
      );
    });
    await auditTicket({ ticketId: ticket.id, actorId: staff.id, eventType: "reply_sent" });
    return NextResponse.json({ ok: true });
  }

  if (action === "assign") {
    await query("update support_tickets set assigned_to = $2, updated_at = now() where id = $1", [ticket.id, staff.id]);
    await auditTicket({ ticketId: ticket.id, actorId: staff.id, eventType: "assigned", detail: { staff_id: staff.id } });
    return NextResponse.json({ ok: true });
  }

  if (action === "update") {
    const status = String(body.status ?? "");
    const priority = String(body.priority ?? "");
    const resolution = typeof body.resolution_summary === "string" ? body.resolution_summary.trim().slice(0, 800) : "";
    if (!["open", "under_review", "awaiting_information", "resolved", "closed"].includes(status)) {
      return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
    }
    if (!["low", "normal", "high", "urgent"].includes(priority)) {
      return NextResponse.json({ error: "Choose a valid priority." }, { status: 400 });
    }
    if ((status === "resolved" || status === "closed") && resolution.length < 5) {
      return NextResponse.json({ error: "Add a short resolution summary before closing the case." }, { status: 400 });
    }
    if (priority !== ticket.priority && staff.role !== "admin") {
      return NextResponse.json({ error: "Only administrators can change a ticket's priority." }, { status: 403 });
    }

    await transaction(async (tx) => {
      await tx.query(
        `update support_tickets set status = $2, priority = $3,
                resolution_summary = case when $4::text = '' then resolution_summary else $4 end,
                resolved_at = case when $2 in ('resolved','closed') then coalesce(resolved_at, now()) else null end,
                updated_at = now()
          where id = $1`,
        [ticket.id, status, priority, resolution],
      );
      await tx.query(
        "insert into ticket_events (ticket_id, actor_id, event_type, detail) values ($1,$2,'status_changed',$3)",
        [ticket.id, staff.id, JSON.stringify({ from: ticket.status, to: status, resolution: resolution || null })],
      );
      if (status === "resolved" || status === "closed") {
        await notify(
          {
            userId: ticket.user_id,
            type: "support_resolved",
            title: `Support case ${ticket.ticket_ref} ${status}`,
            body: resolution || "Your support case has been closed.",
            link: "/student/support",
          },
          tx,
        );
      }
    });
    await auditTicket({
      ticketId: ticket.id,
      actorId: staff.id,
      eventType: "status_updated",
      detail: { from: ticket.status, to: status, priority },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
