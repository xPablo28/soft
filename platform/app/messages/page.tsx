import Link from "next/link";
import { requireUser, dashboardPath } from "@/lib/auth";
import { threadsFor } from "@/lib/messages";
import { PageHeader, EmptyState } from "@/components/ui";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages", robots: { index: false, follow: false } };

export default async function MessagesPage() {
  const user = await requireUser();
  const threads = await threadsFor(user.id, user.role);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Communication"
        title="Messages"
        description="Platform messaging keeps your phone number private. Arrival details and accommodation arrangements are recorded here."
        actions={<Link href={dashboardPath(user.role)} className={ui.btnSecondary}>Back to dashboard</Link>}
      />
      <div className="mt-6">
        {threads.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="Open a conversation from a booking or reservation to coordinate arrival and room details."
          />
        ) : (
          <ul className="divide-y divide-line border border-line bg-surface">
            {threads.map((thread) => (
              <li key={thread.id}>
                <Link href={`/messages/${thread.id}`} className="block p-4 hover:bg-paper">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-950">{thread.subject}</p>
                      <p className="mt-0.5 truncate text-xs text-ink-600">
                        {thread.counterpart ?? "Platform support"} ·{" "}
                        {thread.last_message?.slice(0, 90) ?? "No messages"}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-ink-500">{formatDateTime(thread.last_message_at)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
