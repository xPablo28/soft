import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/ui";
import { TICKET_CATEGORIES } from "@/lib/ticket-categories";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support" };

const STATUS_FILTERS = [
  { value: "", label: "All open" },
  { value: "open", label: "Open" },
  { value: "under_review", label: "Under review" },
  { value: "awaiting_information", label: "Awaiting information" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const CATEGORY_LABELS = new Map<string, string>(TICKET_CATEGORIES.map((category) => [category.value, category.label]));

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireStaff();
  const { status } = await searchParams;
  const active = STATUS_FILTERS.some((filter) => filter.value === status) ? status : undefined;

  const tickets = await query<{
    id: string; ticket_ref: string; subject: string; category: string; priority: string; status: string;
    created_at: string; updated_at: string; user_name: string; user_role: string; user_email: string;
    assigned_to_name: string | null; messages: string;
  }>(
    `select t.id, t.ticket_ref, t.subject, t.category, t.priority, t.status, t.created_at, t.updated_at,
            u.full_name as user_name, u.role as user_role, u.email as user_email,
            a.full_name as assigned_to_name,
            (select count(*) from ticket_events e where e.ticket_id = t.id and e.event_type in ('reply','created'))::text as messages
       from support_tickets t
       join users u on u.id = t.user_id
       left join users a on a.id = t.assigned_to
      where ($1::text is null or t.status = $1::text)
        and ($1::text is not null or t.status in ('open','under_review','awaiting_information'))
      order by case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
               t.updated_at desc
      limit 200`,
    [active ?? null],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer support"
        title="Support tickets"
        description="Tickets from students, managers and ambassadors. Every status change and reply is recorded in the ticket history."
      />
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => (
          <Link key={filter.value || "open"} href={filter.value ? `/admin/support?status=${filter.value}` : "/admin/support"} className={`${ui.btnSmall} ${(active ?? "") === filter.value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {filter.label}
          </Link>
        ))}
      </div>
      {tickets.length === 0 ? (
        <EmptyState title="No tickets" description="Nothing matches this filter." />
      ) : (
        <ul className="space-y-2">
          {tickets.map((ticket) => (
            <li key={ticket.id} className="border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/support/${ticket.id}`} className="text-sm font-semibold text-ink-950 hover:underline">{ticket.subject}</Link>
                    <Badge status={ticket.status} label={ticket.status.replace(/_/g, " ")} />
                    {ticket.priority !== "normal" && <span className="text-[11px] font-medium uppercase text-amber-ink">{ticket.priority}</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500">
                    <span className="font-mono">{ticket.ticket_ref}</span> · {CATEGORY_LABELS.get(ticket.category) ?? ticket.category} ·{" "}
                    {ticket.user_name} ({ticket.user_role}) · {ticket.user_email}
                  </p>
                </div>
                <div className="text-right text-xs text-ink-500">
                  <p>Updated {formatDateTime(ticket.updated_at)}</p>
                  <p>{ticket.messages} message(s){ticket.assigned_to_name ? ` · ${ticket.assigned_to_name}` : " · unassigned"}</p>
                </div>
              </div>
              <div className="mt-2">
                <Link href={`/admin/support/${ticket.id}`} className={ui.btnSmall}>Open ticket</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
