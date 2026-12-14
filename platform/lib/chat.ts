import "server-only";
import { query } from "./db";

import { SUPPORT_LINE } from "./support-line";

/**
 * The live-chat transcript. The support line itself lives in
 * `lib/support-line.ts` so client components can import it without pulling in
 * the database; it is re-exported here for server-side callers.
 */
export { SUPPORT_LINE };
export type ChatMessage = {
  id: string;
  sender: "visitor" | "staff";
  body: string;
  created_at: string;
  author_name: string | null;
};

/** The transcript for one browser's conversation, oldest first. */
export async function getConversation(sessionKey: string): Promise<{
  messages: ChatMessage[];
  status: string;
  session_id: string | null;
}> {
  const session = await query<{ id: string; status: string }>(
    "select id, status from chat_sessions where session_key = $1",
    [sessionKey],
  ).then((rows) => rows[0] ?? null);

  if (!session) {
    return { messages: [], status: "new", session_id: null };
  }

  const messages = await query<ChatMessage>(
    `select id, sender, body, created_at, author_name
       from chat_messages where session_id = $1 order by created_at`,
    [session.id],
  );
  return { messages, status: session.status, session_id: session.id };
}

/** One conversation by id, for the staff transcript. */
export async function chatSession(sessionId: string) {
  const rows = await query<{ id: string; visitor_name: string | null; status: string; created_at: string }>(
    "select id, visitor_name, status, created_at from chat_sessions where id = $1",
    [sessionId],
  );
  return rows[0] ?? null;
}

/** Messages in one conversation, oldest first. */
export async function messagesForSession(sessionId: string): Promise<ChatMessage[]> {
  return query<ChatMessage>(
    `select id, sender, body, created_at, author_name
       from chat_messages where session_id = $1 order by created_at`,
    [sessionId],
  );
}

/** Every conversation, newest activity first, for the staff inbox. */
export async function chatInbox(limit = 40) {
  return query<{
    id: string;
    visitor_name: string | null;
    status: string;
    last_message_at: string;
    created_at: string;
    last_message: string | null;
    unread: string;
    message_count: string;
  }>(
    `select s.id, s.visitor_name, s.status, s.last_message_at, s.created_at,
            (select c.body from chat_messages c where c.session_id = s.id order by c.created_at desc limit 1) as last_message,
            (select count(*)::text from chat_messages c where c.session_id = s.id) as message_count,
            (select count(*)::text from chat_messages c
              where c.session_id = s.id and c.sender = 'visitor'
                and c.created_at > coalesce(
                  (select max(c2.created_at) from chat_messages c2 where c2.session_id = s.id and c2.sender = 'staff'),
                  '-infinity'::timestamptz)) as unread
       from chat_sessions s
      order by s.last_message_at desc
      limit $1`,
    [limit],
  );
}
