import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { SupportForm } from "@/components/SupportForm";
import { formatDate } from "@/lib/ui";
import { TICKET_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support cases" };

export default async function StudentSupportPage() {
  const user = await requireUser(["student"]);
  const [tickets, bookings, reservations] = await Promise.all([
    query<{
      id: string;
      ticket_ref: string;
      subject: string;
      category: string;
      status: string;
      created_at: string;
      updated_at: string;
      resolution_summary: string | null;
      assigned_name: string | null;
    }>(
      `select t.id, t.ticket_ref, t.subject, t.category, t.status, t.created_at, t.updated_at,
              t.resolution_summary, u.full_name as assigned_name
         from support_tickets t left join users u on u.id = t.assigned_to
        where t.user_id = $1 order by t.created_at desc`,
      [user.id],
    ),
    query<{ id: string; label: string }>(
      "select id, booking_ref as label from bookings where student_id = $1 order by created_at desc limit 20",
      [user.id],
    ),
    query<{ id: string; label: string }>(
      "select id, reservation_ref as label from reservations where student_id = $1 order by created_at desc limit 20",
      [user.id],
    ),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Help"
        title="Support cases"
        description="Open a case for payment problems, reservation changes, hostel issues or refunds. Staff can see the booking or reservation you attach."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SupportList tickets={tickets} />

        <section>
          <h2 className={ui.h2}>Open a new case</h2>
          <div className="mt-3">
            <SupportForm bookings={bookings} reservations={reservations} />
          </div>
        </section>
      </div>
    </div>
  );
}

function SupportList({
  tickets,
}: {
  tickets: {
    id: string;
    ticket_ref: string;
    subject: string;
    category: string;
    status: string;
    created_at: string;
    updated_at: string;
    resolution_summary: string | null;
    assigned_name: string | null;
  }[];
}) {
  return (
    <section>
      <h2 className={ui.h2}>Your cases</h2>
      <div className="mt-3">
        {tickets.length === 0 ? (
          <EmptyState title="No open cases" description="If something goes wrong with a payment or a hostel, open a case and our team will respond here." />
        ) : (
          <ul className="space-y-3">
            {tickets.map((ticket) => (
              <li key={ticket.id} className="border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-950">{ticket.subject}</p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      <span className="font-mono">{ticket.ticket_ref}</span> · {ticket.category} · opened{" "}
                      {formatDate(ticket.created_at)}
                    </p>
                  </div>
                  <Badge status={ticket.status} label={TICKET_STATUS_LABELS[ticket.status]} />
                </div>
                {ticket.resolution_summary && (
                  <p className="mt-2 border-t border-line pt-2 text-sm text-ink-700">
                    <span className="font-medium text-ink-900">Resolution:</span> {ticket.resolution_summary}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-ink-500">
                  {ticket.assigned_name ? `Handled by ${ticket.assigned_name}` : "Awaiting assignment"} · last update{" "}
                  {formatDate(ticket.updated_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
