import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { ADMISSION_STATUSES } from "@/lib/student";
import { formatDate } from "@/lib/ui";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Students" };

export default async function AdminStudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; admission?: string }> }) {
  await requireStaff();
  const { q, admission } = await searchParams;
  const search = (q ?? "").trim();
  const admissionFilter = admission ?? "";

  const students = await query<{
    user_id: string; student_ref: string | null; full_name: string; email: string; phone: string | null;
    status: string; admission_status: string | null; created_at: string; universities: string | null;
    email_verified_at: string | null; bookings: string; reservations: string;
  }>(
    `select u.id as user_id, sp.student_ref, u.full_name, u.email, u.phone, u.status, sp.admission_status,
            u.created_at, u.email_verified_at,
            (select string_agg(uni.short_name, ', ' order by uni.short_name) from student_universities su
               join universities uni on uni.id = su.university_id where su.student_id = u.id) as universities,
            (select count(*) from bookings b where b.student_id = u.id)::text as bookings,
            (select count(*) from reservations r where r.student_id = u.id)::text as reservations
       from users u left join student_profiles sp on sp.user_id = u.id
      where u.role = 'student'
        and ($1::text = '' or u.full_name ilike '%' || $1 || '%' or u.email ilike '%' || $1 || '%' or sp.student_ref ilike '%' || $1 || '%')
        and ($2::text = '' or sp.admission_status = $2::text)
      order by u.created_at desc limit 200`,
    [search, admissionFilter],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accounts"
        title="Students"
        description="Registered students with their admission status and platform activity. Contact details are used for support and account action only."
      />
      <form className="flex flex-wrap items-end gap-2" action="/admin/students">
        <div className="min-w-64 flex-1">
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={search} className={ui.input} placeholder="Name, email or student reference" />
        </div>
        <div>
          <label htmlFor="admission" className="label">Admission status</label>
          <select id="admission" name="admission" defaultValue={admissionFilter} className={ui.input}>
            <option value="">All statuses</option>
            {ADMISSION_STATUSES.map((value) => (
              <option key={value} value={value}>{value.replace(/_/g, " ")}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={ui.btn}>Search</button>
      </form>

      {students.length === 0 ? (
        <EmptyState title="No students found" description="Adjust the search or the admission filter." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Universities</th>
                <th className={ui.th}>Admission</th>
                <th className={ui.th}>Activity</th>
                <th className={ui.th}>Joined</th>
                <th className={ui.th}>Account</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.user_id}>
                  <td className={ui.td}>
                    <span className="font-medium text-ink-950">{student.full_name}</span>
                    <span className="block font-mono text-[11px] text-ink-500">{student.student_ref ?? "no reference"}</span>
                    <span className="block text-[11px] text-ink-500">{student.email}</span>
                  </td>
                  <td className={ui.td}>{student.universities ?? <span className="text-ink-400">None</span>}</td>
                  <td className={ui.td}>{student.admission_status ? student.admission_status.replace(/_/g, " ") : <span className="text-ink-400">Not set</span>}</td>
                  <td className={ui.td}>{student.bookings} bookings<br /><span className="text-xs text-ink-500">{student.reservations} reservations</span></td>
                  <td className={ui.td}>{formatDate(student.created_at)}</td>
                  <td className={ui.td}>
                    <Badge status={student.status} label={student.status} />
                    <span className="mt-1 block text-[11px] text-ink-500">{student.email_verified_at ? "email verified" : "email unverified"}</span>
                  </td>
                  <td className={ui.td}><Link href={`/admin/students/${student.user_id}`} className={ui.btnSmall}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
