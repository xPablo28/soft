import "server-only";
import { queryOne } from "./db";

export type StudentProfile = {
  user_id: string;
  student_ref: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  educational_stage: string | null;
  preferred_university_id: string | null;
  preferred_university_name: string | null;
  programme_of_study: string | null;
  admission_status: string;
  expected_academic_year: string | null;
  expected_arrival_date: string | null;
  admission_status_updated_at: string | null;
};

export async function getStudentProfile(userId: string): Promise<StudentProfile | null> {
  return queryOne<StudentProfile>(
    `select sp.user_id, sp.student_ref, u.full_name, u.email, u.phone, sp.educational_stage,
            sp.preferred_university_id, uni.name as preferred_university_name, sp.programme_of_study,
            sp.admission_status, sp.expected_academic_year, sp.expected_arrival_date::text as expected_arrival_date,
            sp.admission_status_updated_at
       from student_profiles sp
       join users u on u.id = sp.user_id
       left join universities uni on uni.id = sp.preferred_university_id
      where sp.user_id = $1`,
    [userId],
  );
}

export async function studentUniversities(userId: string) {
  return (await import("./db")).query<{ id: string; university_id: string; name: string; short_name: string | null; is_preferred: boolean }>(
    `select su.id, su.university_id, u.name, u.short_name, su.is_preferred
       from student_universities su join universities u on u.id = su.university_id
      where su.student_id = $1 order by su.is_preferred desc, u.name`,
    [userId],
  );
}

/** Statuses after which a student can no longer buy a reservation at a hostel. */
export const ADMISSION_STATUSES = [
  "planning_to_apply",
  "application_submitted",
  "awaiting_admission",
  "admission_received",
  "admission_accepted",
  "admission_declined",
  "university_changed",
  "currently_enrolled",
] as const;
