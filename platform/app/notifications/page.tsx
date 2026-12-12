import Link from "next/link";
import { requireUser, dashboardPath } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await query<{
    id: string;
    title: string;
    body: string | null;
    link: string | null;
    read_at: string | null;
    created_at: string;
    email_status: string;
  }>(
    "select id, title, body, link, read_at, created_at, email_status from notifications where user_id = $1 order by created_at desc limit 100",
    [user.id],
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Updates"
        title="Notifications"
        description="Payment, reservation, booking and account updates. Email copies are queued for the same events."
        actions={<Link href={dashboardPath(user.role)} className={ui.btnSecondary}>Back to dashboard</Link>}
      />

      <div className="mt-6">
        {items.length === 0 ? (
          <EmptyState title="Nothing yet" description="You will be notified about payments, reservation decisions, booking confirmation and expiry reminders." />
        ) : (
          <ul className="divide-y divide-line border border-line bg-surface">
            {items.map((item) => (
              <li key={item.id} className={`p-4 ${item.read_at ? "" : "bg-flame-50/30"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-950">{item.title}</p>
                    {item.body && <p className="mt-0.5 text-sm leading-relaxed text-ink-600">{item.body}</p>}
                    {item.link && (
                      <Link href={item.link} className="mt-1 inline-block text-xs font-medium text-flame-700 hover:underline">
                        Open
                      </Link>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] text-ink-500">{formatDateTime(item.created_at)}</p>
                    <p className="mt-0.5 text-[11px] text-ink-400">email: {item.email_status}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
