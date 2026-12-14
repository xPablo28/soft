import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne, transaction } from "@/lib/db";
import { isoDate } from "@/lib/validation";
import { ADMISSION_STATUSES } from "@/lib/student";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Students only." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const admissionStatus = String(body.admission_status ?? "");
  if (!(ADMISSION_STATUSES as readonly string[]).includes(admissionStatus)) {
    return NextResponse.json({ error: "Choose a valid admission status." }, { status: 400 });
  }

  const universityIds = Array.isArray(body.universities)
    ? body.universities.filter((value): value is string => typeof value === "string").slice(0, 8)
    : [];
  const preferred = typeof body.preferred_university_id === "string" ? body.preferred_university_id : null;
  if (preferred && !universityIds.includes(preferred)) {
    return NextResponse.json({ error: "Select the preferred university from your list." }, { status: 400 });
  }
  if (universityIds.length > 0) {
    const found = await query<{ id: string }>("select id from universities where id = any($1) and is_active", [
      universityIds,
    ]);
    if (found.length !== universityIds.length) {
      return NextResponse.json({ error: "One of the selected universities is not available." }, { status: 400 });
    }
  }

  const campusIdForPayload =
    typeof body.campus_id === "string" && /^[0-9a-f-]{36}$/i.test(body.campus_id) ? body.campus_id : null;
  const arrival = body.expected_arrival_date ? isoDate(body.expected_arrival_date) : null;
  if (body.expected_arrival_date && !arrival) {
    return NextResponse.json({ error: "Enter a valid arrival date." }, { status: 400 });
  }

  const profile = await queryOne<{ admission_status: string }>(
    "select admission_status from student_profiles where user_id = $1",
    [user.id],
  );
  const statusChanged = profile?.admission_status && profile.admission_status !== admissionStatus;

  await transaction(async (tx) => {
    await tx.query(
      `update student_profiles set
         educational_stage = $2,
         programme_of_study = $3,
         admission_status = $4,
         admission_status_updated_at = case when admission_status <> $4 then now() else admission_status_updated_at end,
         expected_academic_year = $5,
         expected_arrival_date = $6,
         preferred_university_id = $7,
         updated_at = now()
       where user_id = $1`,
      [
        user.id,
        String(body.educational_stage ?? "").slice(0, 120) || null,
        String(body.programme_of_study ?? "").slice(0, 160) || null,
        admissionStatus,
        String(body.expected_academic_year ?? "").slice(0, 20) || null,
        arrival,
        preferred || null,
      ],
    );

    await tx.query("delete from student_universities where student_id = $1", [user.id]);
    for (const universityId of universityIds) {
      await tx.query(
        `insert into student_universities (student_id, university_id, campus_id, is_preferred)
         values ($1, $2, $3, $4) on conflict (student_id, university_id)
         do update set is_preferred = excluded.is_preferred, campus_id = excluded.campus_id`,
        [user.id, universityId, universityId === preferred ? campusIdForPayload : null, universityId === preferred],
      );
    }
  });

  await writeAudit({
    action: statusChanged ? "student.admission_status_changed" : "student.profile_updated",
    actorId: user.id,
    actorRole: "student",
    entityType: "student_profile",
    entityId: user.id,
    detail: statusChanged ? { from: profile?.admission_status, to: admissionStatus } : { universities: universityIds.length },
  });

  return NextResponse.json({ ok: true });
}

/** The signed-in student's academic profile, used by the profile page and API clients. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Student accounts only." }, { status: 403 });

  const profile = await queryOne<{
    student_ref: string | null; educational_stage: string | null; programme_of_study: string | null;
    admission_status: string; expected_academic_year: string | null; expected_arrival_date: string | null;
    preferred_university_id: string | null; admission_status_updated_at: string | null;
  }>(
    `select student_ref, educational_stage, programme_of_study, admission_status, expected_academic_year,
            expected_arrival_date::text, preferred_university_id, admission_status_updated_at
       from student_profiles where user_id = $1`,
    [user.id],
  );
  if (!profile) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  const universities = await query<{
    id: string; university_id: string; name: string; short_name: string | null;
    is_preferred: boolean; campus_id: string | null; campus_name: string | null;
  }>(
    `select su.id, su.university_id, u.name, u.short_name, su.is_preferred,
            c.id as campus_id, c.name as campus_name
       from student_universities su
       join universities u on u.id = su.university_id
       left join campuses c on c.id = su.campus_id
      where su.student_id = $1
      order by su.is_preferred desc, u.name`,
    [user.id],
  );

  return NextResponse.json({
    profile: {
      ...profile,
      student_ref: user.student_ref ?? profile.student_ref,
      universities,
    },
  });
}

/**
 * Profile updates are posted to the same endpoint. PATCH is accepted as an
 * alias so clients can use a conventional verb.
 */
export async function PATCH(request: Request) {
  return POST(request);
}
