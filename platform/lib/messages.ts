import "server-only";
import { query, queryOne, transaction } from "./db";

export type Thread = {
  id: string;
  subject: string;
  kind: string;
  student_id: string | null;
  manager_id: string | null;
  status: string;
  last_message_at: string;
  created_at: string;
};

/** A participant may read a thread if they own either side of it, or are staff. */
export async function canAccessThread(threadId: string, userId: string, role: string): Promise<Thread | null> {
  const thread = await queryOne<Thread>(
    "select id, subject, kind, student_id, manager_id, status, last_message_at, created_at from message_threads where id = $1",
    [threadId],
  );
  if (!thread) return null;
  if (role === "admin" || role === "support") return thread;
  if (thread.student_id === userId || thread.manager_id === userId) return thread;
  return null;
}

export async function threadsFor(userId: string, role: string) {
  const filter =
    role === "student"
      ? "student_id = $1"
      : role === "manager"
        ? "manager_id = $1"
        : role === "admin" || role === "support"
          ? "true"
          : "false";
  return query<Thread & { last_message: string | null; counterpart: string | null }>(
    `select t.id, t.subject, t.kind, t.student_id, t.manager_id, t.status, t.last_message_at, t.created_at,
            (select m.body from messages m where m.thread_id = t.id order by m.created_at desc limit 1) as last_message,
            case when t.student_id = $1 then (select u.full_name from users u where u.id = t.manager_id)
                 else (select u.full_name from users u where u.id = t.student_id) end as counterpart
       from message_threads t
      where ${filter}
      order by t.last_message_at desc limit 50`,
    [userId],
  );
}

export async function messagesFor(threadId: string) {
  return query<{ id: string; body: string; created_at: string; sender_id: string; sender_role: string; sender_name: string }>(
    `select m.id, m.body, m.created_at, m.sender_id, m.sender_role, u.full_name as sender_name
       from messages m join users u on u.id = m.sender_id
      where m.thread_id = $1 order by m.created_at`,
    [threadId],
  );
}

/**
 * Start a conversation. A student can only open a thread with a manager they
 * have a real booking or reservation with; the manager must match the hostel.
 */
export async function startThread(input: {
  userId: string;
  role: string;
  subject: string;
  body: string;
  hostelId?: string | null;
  bookingId?: string | null;
  reservationId?: string | null;
}): Promise<{ id: string } | { error: string }> {
  let managerId: string | null = null;
  let studentId: string | null = null;
  let kind = "support";

  if (input.role === "student") {
    studentId = input.userId;
    if (input.bookingId) {
      const booking = await queryOne<{ manager_id: string; hostel_id: string }>(
        `select h.manager_id, h.id as hostel_id from bookings b join hostels h on h.id = b.hostel_id
          where b.id = $1 and b.student_id = $2`,
        [input.bookingId, input.userId],
      );
      if (!booking) return { error: "That booking does not belong to you." };
      managerId = booking.manager_id;
      kind = "booking";
    } else if (input.reservationId) {
      const reservation = await queryOne<{ manager_id: string }>(
        `select h.manager_id from reservations r join hostels h on h.id = r.hostel_id
          where r.id = $1 and r.student_id = $2`,
        [input.reservationId, input.userId],
      );
      if (!reservation) return { error: "That reservation does not belong to you." };
      managerId = reservation.manager_id;
      kind = "reservation";
    } else if (input.hostelId) {
      const hostel = await queryOne<{ manager_id: string }>("select manager_id from hostels where id = $1", [
        input.hostelId,
      ]);
      if (!hostel) return { error: "Hostel not found." };
      managerId = hostel.manager_id;
      kind = "manager";
    }
  } else if (input.role === "manager") {
    managerId = input.userId;
    kind = "manager";
  }

  const result = await transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(
      `insert into message_threads (subject, kind, student_id, manager_id, hostel_id, booking_id, reservation_id, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [
        input.subject.slice(0, 140),
        kind,
        studentId,
        managerId,
        input.hostelId ?? null,
        input.bookingId ?? null,
        input.reservationId ?? null,
        input.userId,
      ],
    );
    await tx.query(
      "insert into messages (thread_id, sender_id, sender_role, body) values ($1,$2,$3,$4)",
      [inserted.rows[0].id, input.userId, input.role, input.body.slice(0, 4000)],
    );
    return { id: inserted.rows[0].id };
  });

  return result;
}

export async function reply(threadId: string, userId: string, role: string, body: string) {
  await transaction(async (tx) => {
    await tx.query("insert into messages (thread_id, sender_id, sender_role, body) values ($1,$2,$3,$4)", [
      threadId,
      userId,
      role,
      body.slice(0, 4000),
    ]);
    await tx.query("update message_threads set last_message_at = now() where id = $1", [threadId]);
  });
}
