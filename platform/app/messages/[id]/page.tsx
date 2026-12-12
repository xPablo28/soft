import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, dashboardPath } from "@/lib/auth";
import { canAccessThread, messagesFor } from "@/lib/messages";
import { PageHeader } from "@/components/ui";
import { MessageComposer } from "@/components/MessageComposer";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conversation", robots: { index: false, follow: false } };

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const thread = await canAccessThread(id, user.id, user.role);
  if (!thread) notFound();
  const messages = await messagesFor(thread.id);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow={`Conversation ${thread.kind}`}
        title={thread.subject}
        actions={<Link href={dashboardPath(user.role)} className={ui.btnSecondary}>Dashboard</Link>}
      />
      <ol className="mt-6 space-y-3">
        {messages.map((message) => {
          const mine = message.sender_id === user.id;
          return (
            <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] border px-4 py-3 ${
                  mine ? "border-flame-600/30 bg-flame-50" : "border-line bg-surface"
                }`}
              >
                <p className="text-xs font-medium text-ink-700">
                  {mine ? "You" : message.sender_name}{" "}
                  <span className="font-normal text-ink-500">· {message.sender_role}</span>
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-800">{message.body}</p>
                <p className="mt-1.5 text-[11px] text-ink-400">{formatDateTime(message.created_at)}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-6">
        <MessageComposer threadId={thread.id} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-500">
        Do not send card details, mobile money PINs or other passwords in messages. Platform staff may review
        conversations to resolve disputes.
      </p>
    </div>
  );
}
