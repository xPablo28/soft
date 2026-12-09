import "server-only";
import { query } from "./db";
import type { Tx } from "./db";

export type NotificationInput = {
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  email?: boolean;
};

/**
 * In-app notifications are stored immediately. Email is queued: the delivery
 * worker (or a transactional email provider configured later) picks up rows
 * whose email_status is 'queued'. Nothing is silently reported as sent.
 */
export async function notify(input: NotificationInput, tx?: Tx): Promise<void> {
  const sql = `insert into notifications (user_id, type, title, body, link, email_status)
               values ($1, $2, $3, $4, $5, $6)`;
  const params = [
    input.userId,
    input.type,
    input.title,
    input.body ?? null,
    input.link ?? null,
    input.email === false ? "skipped" : "queued",
  ];
  if (tx) {
    await tx.query(sql, params);
    return;
  }
  await query(sql, params);
}

export async function notifyMany(inputs: NotificationInput[], tx?: Tx): Promise<void> {
  for (const input of inputs) await notify(input, tx);
}
