import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { chatInbox, chatSession, messagesForSession } from "@/lib/chat";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { ChatReply } from "@/components/ChatReply";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live chat", robots: { index: false, follow: false } };

export default async function StaffChatPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  await requireStaff();
  const { session } = await searchParams;
  const conversations = await chatInbox();
  const active = session ? conversations.find((item) => item.id === session) ?? conversations[0] : conversations[0];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Support desk"
        title="Live chat"
        description="Conversations started from the chat button on the site. Visitors do not need an account; replies appear on their screen within a few seconds."
        actions={
          <Link href="/admin/support" className={ui.btnSecondary}>
            Support cases
          </Link>
        }
      />

      {conversations.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No conversations yet"
            description="When a visitor writes to the support desk from the chat button, the conversation appears here."
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <ul className="divide-y divide-line border border-line bg-surface">
            {conversations.map((conversation) => {
              const selected = conversation.id === active?.id;
              const unread = Number(conversation.unread ?? 0);
              return (
                <li key={conversation.id}>
                  <Link
                    href={`/admin/chat?session=${conversation.id}`}
                    className={`block p-3.5 ${selected ? "bg-flame-50/60" : "hover:bg-paper"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink-950">
                        {conversation.visitor_name?.trim() || "Visitor"}
                      </p>
                      {unread > 0 && (
                        <span className="shrink-0 rounded-full bg-flame-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {unread} new
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-xs text-ink-600">{conversation.last_message ?? "—"}</p>
                    <p className="mt-1 text-[11px] text-ink-500">{formatDateTime(conversation.last_message_at)}</p>
                  </Link>
                </li>
              );
            })}
          </ul>

          {active && <ChatTranscript sessionId={active.id} />}
        </div>
      )}
    </div>
  );
}

async function ChatTranscript({ sessionId }: { sessionId: string }) {
  const session = await chatSession(sessionId);
  const messages = await messagesForSession(sessionId);
  if (!session) return null;
  return (
    <section className="flex min-h-[28rem] flex-col border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-ink-950">{session.visitor_name?.trim() || "Visitor"}</p>
          <p className="text-[11px] text-ink-500">Started {formatDateTime(session.created_at)}</p>
        </div>
        <Badge
          status={session.status === "open" ? "pending" : "closed"}
          label={session.status === "open" ? "Open" : "Closed"}
        />
      </header>
      <ol className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((message) => (
          <li key={message.id} className={`flex ${message.sender === "staff" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] border px-3.5 py-2.5 ${
                message.sender === "staff" ? "border-flame-600/30 bg-flame-50" : "border-line bg-paper"
              }`}
            >
              <p className="text-[11px] font-medium text-ink-700">
                {message.sender === "staff" ? message.author_name ?? "Support" : "Visitor"}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-800">{message.body}</p>
              <p className="mt-1 text-[10px] text-ink-400">{formatDateTime(message.created_at)}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="border-t border-line p-4">
        <ChatReply sessionId={sessionId} status={session.status} />
      </div>
    </section>
  );
}
