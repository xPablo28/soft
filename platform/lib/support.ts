import "server-only";
import { query, transaction } from "./db";
import { nextReference } from "./references";
import { notify } from "./notifications";
import { writeAudit } from "./audit";
import { TICKET_CATEGORIES } from "./ticket-categories";

export { TICKET_CATEGORIES };


export async function createTicket(input: {
  userId: string;
  role: string;
  category: string;
  subject: string;
  description: string;
  bookingId?: string | null;
  reservationId?: string | null;
}): Promise<{ id: string; ticketRef: string }> {
  return transaction(async (tx) => {
    const ticketRef = await nextReference(tx, "ticket");
    const inserted = await tx.query<{ id: string }>(
      `insert into support_tickets (ticket_ref, user_id, category, subject, description,
                                    related_booking_id, related_reservation_id)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [
        ticketRef,
        input.userId,
        input.category,
        input.subject.slice(0, 140),
        input.description.slice(0, 4000),
        input.bookingId ?? null,
        input.reservationId ?? null,
      ],
    );
    const id = inserted.rows[0].id;
    await tx.query(
      `insert into ticket_events (ticket_id, actor_id, event_type, detail)
       values ($1, $2, 'created', $3)`,
      [id, input.userId, JSON.stringify({ role: input.role })],
    );
    await notify(
      {
        userId: input.userId,
        type: "support",
        title: `Support case ${ticketRef} received`,
        body: "Our team has your case. You can follow the status and reply in the support centre.",
        link: input.role === "student" ? "/student/support" : "/support",
      },
      tx,
    );
    return { id, ticketRef };
  });
}

export async function ticketsForUser(userId: string) {
  return query<{
    id: string;
    ticket_ref: string;
    subject: string;
    category: string;
    status: string;
    created_at: string;
    updated_at: string;
    resolution_summary: string | null;
  }>(
    "select id, ticket_ref, subject, category, status, created_at, updated_at, resolution_summary from support_tickets where user_id = $1 order by created_at desc",
    [userId],
  );
}

export async function auditTicket(input: {
  ticketId: string;
  actorId: string;
  eventType: string;
  detail?: Record<string, unknown>;
}) {
  await query(
    "insert into ticket_events (ticket_id, actor_id, event_type, detail) values ($1,$2,$3,$4)",
    [input.ticketId, input.actorId, input.eventType, JSON.stringify(input.detail ?? {})],
  );
  await writeAudit({
    action: `ticket.${input.eventType}`,
    actorId: input.actorId,
    entityType: "support_ticket",
    entityId: input.ticketId,
    detail: input.detail,
  });
}
