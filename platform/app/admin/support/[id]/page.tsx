import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, PageHeader } from "@/components/ui";
import { TicketWorkspace } from "@/components/TicketWorkspace";
import { formatDateTime, ui } from "@/lib/ui";
import { TICKET_CATEGORIES } from "@/lib/ticket-categories";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ticket" };

const CATEGORY_LABELS = new Map<string, string>(TICKET_CATEGORIES.map((category) => [category.value, category.label]));

export default async function AdminTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;
  const ticket = await queryOne<{
    id: string; ticket_ref: string; subject: string; description: string; category: string; priority: string;
    status: string; created_at: string; updated_at: string; resolved_at: string | null;
    user_id: string; user_name: string; user_role: string; user_email: string; user_phone: string | null;
    assigned_to: string | null; assigned_to_name: string | null;
    booking_ref: string | null; booking_id: string | null; reservation_ref: string | null; reservation_id: string | null;
  }>(
    `select t.id, t.ticket_ref, t.subject, t.description, t.category, t.priority, t.status, t.created_at,
            t.updated_at, t.resolved_at, t.user_id, u.full_name as user_name, u.role as user_role, u.email as user_email,
            u.phone as user_phone, t.assigned_to, a.full_name as assigned_to_name,
            b.booking_ref, b.id as booking_id, r.reservation_ref, r.id as reservation_id
       from support_tickets t
       join users u on u.id = t.user_id
       left join users a on a.id = t.assigned_to
       left join bookings b on b.id = t.related_booking_id
       left join reservations r on r.id = t.related_reservation_id
      where t.id = $1`,
    [id],
  );
  if (!ticket) notFound();

  const events = await query<{
    id: string; event_type: string; detail: string | null; created_at: string; actor_name: string | null; actor_role: string | null;
  }>(
    `select e.id, e.event_type, e.detail, e.created_at, a.full_name as actor_name, a.role as actor_role
       from ticket_events e left join users a on a.id = e.actor_id
      where e.ticket_id = $1 order by e.created_at`,
    [ticket.id],
  );

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/support", label: "Support" }, { label: ticket.ticket_ref }]} />
      <PageHeader
        eyebrow={`${ticket.ticket_ref} · ${CATEGORY_LABELS.get(ticket.category) ?? ticket.category}`}
        title={ticket.subject}
        description={`${ticket.user_name} (${ticket.user_role}) · ${ticket.user_email}${ticket.user_phone ? ` · ${ticket.user_phone}` : ""}`}
        actions={<Badge status={ticket.status} label={ticket.status.replace(/_/g, " ")} />}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <TicketWorkspace
          ticketId={ticket.id}
          staffRole={staff.role}
          currentPriority={ticket.priority}
          currentStatus={ticket.status}
          events={events}
          description={ticket.description}
          links={{
            booking: ticket.booking_id ? { id: ticket.booking_id, ref: ticket.booking_ref } : null,
            reservation: ticket.reservation_id ? { id: ticket.reservation_id, ref: ticket.reservation_ref } : null,
            user: { id: ticket.user_id, role: ticket.user_role },
          }}
        />
        <aside className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h3}>Context</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div><dt className="text-xs text-ink-500">Opened</dt><dd>{formatDateTime(ticket.created_at)}</dd></div>
              <div><dt className="text-xs text-ink-500">Assigned to</dt><dd>{ticket.assigned_to_name ?? "Unassigned"}</dd></div>
              {ticket.resolved_at && <div><dt className="text-xs text-ink-500">Resolved</dt><dd>{formatDateTime(ticket.resolved_at)}</dd></div>}
              {ticket.booking_ref && <div><dt className="text-xs text-ink-500">Booking</dt><dd className="font-mono text-xs">{ticket.booking_ref}</dd></div>}
              {ticket.reservation_ref && <div><dt className="text-xs text-ink-500">Reservation</dt><dd className="font-mono text-xs">{ticket.reservation_ref}</dd></div>}
            </dl>
            <p className="mt-2 text-[11px] text-ink-500">
              Contact details are visible to staff only. They are never shown to hostel managers by default.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
