import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { query, queryOne, transaction } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { writeAudit } from "./audit";
import { nextReference } from "./references";

export const SESSION_COOKIE = "hg_session";
const SESSION_HOURS = 12;

export type Role = "student" | "manager" | "ambassador" | "admin" | "support";

export type SessionUser = {
  id: string;
  role: Role;
  full_name: string;
  email: string;
  phone: string | null;
  status: "active" | "suspended" | "pending";
  must_change_password: boolean;
  student_ref: string | null;
  manager_ref: string | null;
  ambassador_ref: string | null;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  return sha256(`${process.env.THROTTLE_SALT ?? "hostel-platform"}:${ip}`).slice(0, 40);
}

export async function requestIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip");
}

export async function createSession(userId: string, userAgent: string | null): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const ip = hashIp(await requestIp());
  await query(
    `insert into auth_sessions (user_id, token_hash, user_agent, ip_hash, expires_at)
     values ($1, $2, $3, $4, now() + make_interval(hours => $5))`,
    [userId, sha256(token), userAgent?.slice(0, 300) ?? null, ip, SESSION_HOURS],
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await query("delete from auth_sessions where token_hash = $1", [sha256(token)]);
  }
  store.delete(SESSION_COOKIE);
}

/** Read the authenticated account, including one restricted to a first-login password change. */
const sessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await queryOne<SessionUser>(
    `select u.id, u.role, u.full_name, u.email, u.phone, u.status, u.must_change_password,
            sp.student_ref, hm.manager_ref, am.ambassador_ref
       from auth_sessions s
       join users u on u.id = s.user_id
       left join student_profiles sp on sp.user_id = u.id
       left join hostel_managers hm on hm.user_id = u.id
       left join ambassadors am on am.user_id = u.id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  if (!row || row.status === "suspended") return null;
  return row;
});

/** Normal authenticated user. Pending-password sessions are blocked from normal app/API access. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const user = await sessionUser();
  return user?.must_change_password ? null : user;
});

/** The only session allowed to access the mandatory first-login password-change screen. */
export const pendingPasswordChangeUser = cache(async (): Promise<SessionUser | null> => {
  const user = await sessionUser();
  return user?.must_change_password ? user : null;
});

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "admin";
}

export function isStaff(user: SessionUser | null): boolean {
  return user?.role === "admin" || user?.role === "support";
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    if (await pendingPasswordChangeUser()) redirect("/change-password");
    redirect("/login");
  }
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    if (await pendingPasswordChangeUser()) redirect("/change-password");
    redirect("/admin/login");
  }
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

export async function requireStaff(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    if (await pendingPasswordChangeUser()) redirect("/change-password");
    redirect("/admin/login");
  }
  if (!isStaff(user)) redirect("/dashboard");
  return user;
}

/** The dashboard home for each role. */
export function dashboardPath(role: Role): string {
  switch (role) {
    case "admin":
    case "support":
      return "/admin";
    case "manager":
      return "/manager";
    case "ambassador":
      return "/ambassador";
    default:
      return "/student";
  }
}

// ---------------------------------------------------------------------------
// Sign-in with throttle (6 failures per key for 15 minutes)
// ---------------------------------------------------------------------------
const MAX_FAILURES = 6;
const LOCK_MINUTES = 15;

async function throttleKeys(email: string): Promise<string[]> {
  const keys = [`email:${email.toLowerCase()}`];
  const ip = await requestIp();
  if (ip) keys.push(`ip:${hashIp(ip)}`);
  return keys;
}

export async function signIn(
  email: string,
  password: string,
  options: { staffOnly?: boolean; userAgent?: string | null } = {},
): Promise<{ ok: true; user: { role: Role }; passwordChangeRequired: boolean } | { ok: false; error: string }> {
  const given = email.trim().toLowerCase();
  const keys = await throttleKeys(given);

  for (const key of keys) {
    const row = await queryOne<{ failures: number; locked_until: string | null }>(
      "select failures, locked_until from auth_throttle where key = $1",
      [key],
    );
    if (row?.locked_until && new Date(row.locked_until) > new Date()) {
      return { ok: false, error: "Too many failed attempts. Try again in a few minutes." };
    }
  }

  const user = await queryOne<{
    id: string;
    role: Role;
    status: string;
    password_hash: string | null;
    full_name: string;
    must_change_password: boolean;
  }>("select id, role, status, password_hash, full_name, must_change_password from users where lower(email) = $1", [given]);

  const allowed = process.env.ADMIN_ALLOWED_EMAILS?.split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (
    options.staffOnly &&
    (user?.role === "admin" || user?.role === "support") &&
    allowed?.length &&
    !allowed.includes(given)
  ) {
    return { ok: false, error: "This account is not authorised for the administrator console." };
  }

  const passwordOk = await verifyPassword(password, user?.password_hash ?? null);
  if (!user || !passwordOk || user.status === "suspended") {
    for (const key of keys) {
      await query(
        `insert into auth_throttle (key, failures, locked_until) values ($1, 1, null)
         on conflict (key) do update set
           failures = case when auth_throttle.updated_at < now() - interval '15 minutes' then 1 else auth_throttle.failures + 1 end,
           locked_until = case
             when (case when auth_throttle.updated_at < now() - interval '15 minutes' then 0 else auth_throttle.failures end) + 1 >= $2
             then now() + make_interval(mins => $3) else null end,
           updated_at = now()`,
        [key, MAX_FAILURES, LOCK_MINUTES],
      );
    }
    await writeAudit({
      action: "auth.login_failed",
      actorId: user?.id ?? null,
      actorRole: user?.role ?? null,
      entityType: "user",
      entityId: user?.id ?? null,
      detail: { email: given },
    });
    return { ok: false, error: "Email address or password is incorrect." };
  }

  if (options.staffOnly && user.role !== "admin" && user.role !== "support") {
    return { ok: false, error: "This sign-in is for administrators and support staff." };
  }

  for (const key of keys) {
    await query("delete from auth_throttle where key = $1", [key]);
  }

  await createSession(user.id, options.userAgent ?? null);
  await query("update users set updated_at = now() where id = $1", [user.id]);
  await writeAudit({
    action: "auth.login",
    actorId: user.id,
    actorRole: user.role,
    entityType: "user",
    entityId: user.id,
  });

  return {
    ok: true,
    user: { role: user.role },
    passwordChangeRequired: user.must_change_password,
  };
}

// ---------------------------------------------------------------------------
// Registration helpers
// ---------------------------------------------------------------------------
export async function registerUser(input: {
  role: Exclude<Role, "admin" | "support">;
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  const exists = await queryOne("select 1 from users where lower(email) = $1", [email]);
  if (exists) return { ok: false, error: "An account with this email address already exists." };

  const password_hash = await hashPassword(input.password);

  const userId = await transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(
      `insert into users (role, full_name, email, phone, password_hash, status)
       values ($1, $2, $3, $4, $5, 'active') returning id`,
      [input.role, input.fullName.trim(), email, input.phone.trim(), password_hash],
    );
    const id = inserted.rows[0].id;
    if (input.role === "student") {
      await tx.query("insert into student_profiles (user_id) values ($1)", [id]);
      const ref = await nextReference(tx, "student");
      await tx.query("update student_profiles set student_ref = $2 where user_id = $1", [id, ref]);
    } else if (input.role === "manager") {
      await tx.query("insert into hostel_managers (user_id, business_name) values ($1, $2)", [
        id,
        input.fullName.trim(),
      ]);
    }
    return id;
  });

  await writeAudit({
    action: "auth.registered",
    actorId: userId,
    actorRole: input.role,
    entityType: "user",
    entityId: userId,
  });

  return { ok: true, userId };
}

/** Invalidate every live session for a user (used when an account is suspended). */
export async function revokeSessions(userId: string): Promise<void> {
  await query("delete from auth_sessions where user_id = $1", [userId]);
}
