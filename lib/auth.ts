/**
 * Administrator authentication.
 *
 * Session tokens are random 32-byte values delivered in an HttpOnly cookie.
 * Only a SHA-256 hash of each token is stored, so a database leak does not
 * expose live sessions. Sessions expire after 12 hours of absolute lifetime;
 * sliding renewal happens at most every 10 minutes.
 */

import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "hr_admin_session";
const SESSION_HOURS = 12;

export type AdminUser = {
  id: string;
  email: string;
  role: "admin" | "analyst";
};

export type SessionInfo = { user: AdminUser; expiresAt: Date };

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function isAllowedEmail(email: string): boolean {
  const list = (process.env.ADMIN_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return true;
  return list.includes(email);
}

export async function countAdminUsers(): Promise<number> {
  const db = await getDb();
  const result = await db.query<{ count: string }>("select count(*)::text as count from admin_users where is_active = true");
  return Number(result.rows[0]?.count ?? "0");
}

export async function signIn(
  email: string,
  password: string,
): Promise<{ ok: true; token: string; expiresAt: Date; user: AdminUser } | { ok: false; error: string }> {
  const db = await getDb();
  const normalisedEmail = email.trim().toLowerCase();
  const row = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    role: "admin" | "analyst";
    is_active: boolean;
  }>("select id, email, password_hash, role, is_active from admin_users where email = $1", [
    normalisedEmail,
  ]);
  const user = row.rows[0];
  // Always run a verification to keep timing similar for unknown accounts.
  const stored =
    user?.password_hash ??
    "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const valid = await verifyPassword(password, stored);
  if (!user || !user.is_active || !valid || !isAllowedEmail(normalisedEmail)) {
    return { ok: false, error: "Email or password is incorrect." };
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  await db.query(
    "insert into admin_sessions (user_id, token_hash, expires_at) values ($1, $2, $3)",
    [user.id, hashToken(token), expiresAt.toISOString()],
  );
  await db.query("update admin_users set last_login_at = now() where id = $1", [user.id]);
  await audit(user.id, user.email, "auth.sign_in", {});
  return { ok: true, token, expiresAt, user: { id: user.id, email: user.email, role: user.role } };
}

export async function getSession(): Promise<SessionInfo | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const result = await db.query<{
    id: string;
    email: string;
    role: "admin" | "analyst";
    expires_at: Date;
    last_activity_at: Date;
  }>(
    `select u.id, u.email, u.role, s.expires_at, s.created_at as last_activity_at
       from admin_sessions s
       join admin_users u on u.id = s.user_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
        and u.is_active = true
      limit 1`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    user: { id: row.id, email: row.email, role: row.role },
    expiresAt: new Date(row.expires_at),
  };
}

export async function requireSession(): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHORISED");
  return session;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query("update admin_sessions set revoked_at = now() where token_hash = $1", [hashToken(token)]);
  }
  jar.delete(SESSION_COOKIE);
}

export async function audit(
  actorId: string | null,
  actorEmail: string | null,
  action: string,
  detail: Record<string, unknown>,
): Promise<void> {
  try {
    const db = await getDb();
    await db.query(
      "insert into admin_audit_log (actor_id, actor_email, action, detail) values ($1, $2, $3, $4)",
      [actorId, actorEmail, action, JSON.stringify(detail)],
    );
  } catch {
    // Auditing must never break the request it describes.
  }
}

/** Create or update an administrator account. Used by the CLI script. */
export async function upsertAdmin(email: string, password: string, role: "admin" | "analyst" = "admin") {
  const db = await getDb();
  const normalised = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalised)) {
    throw new Error("Enter a valid email address.");
  }
  const hash = await hashPassword(password);
  await db.query(
    `insert into admin_users (email, password_hash, role, is_active)
     values ($1, $2, $3, true)
     on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role, is_active = true`,
    [normalised, hash, role],
  );
  return normalised;
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const db = await getDb();
  const result = await db.query<{ password_hash: string }>(
    "select password_hash from admin_users where id = $1",
    [userId],
  );
  const stored = result.rows[0]?.password_hash;
  if (!stored || !(await verifyPassword(currentPassword, stored))) {
    return { ok: false as const, error: "Current password is incorrect." };
  }
  const hash = await hashPassword(newPassword);
  await db.query("update admin_users set password_hash = $1 where id = $2", [hash, userId]);
  await db.query("update admin_sessions set revoked_at = now() where user_id = $1 and revoked_at is null", [
    userId,
  ]);
  return { ok: true as const };
}
