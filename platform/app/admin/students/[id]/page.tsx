import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { AccountAction } from "@/components/AccountAction";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { BOOKING_STATUS_LABELS, RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student" };

export default async function AdminStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;

  const student = await queryOne<{
    id: string; full_name: string; email: string; phone: string | null; status: string; created_at: string;
    email_verified_at: string | null; student_ref: string | null; educational_stage: string | null;
    programme_of_study: string | null; admission_status: string; expected_academic_year: string | null;
    expected_arrival_date: string | null; admission_status_updated_at: string | null;
  }>(
    `select u.id, u.full_name, u.email, u.phone, u.status, u.created_at, u.email_verified_at,
            sp.student_ref, sp.educational_stage, sp.programme_of_study, sp.admission_status,
            sp.expected_academic_year, sp.expected_arrival_date::text, sp.admission_status_updated_at
       from users u left join student_profiles sp on sp.user_id = u.id
      where u.id = $1 and u.role = 'student'`,
    [id],
  );
  if (!student) notFound();

  const [universities, bookings, reservations, referrals, tickets] = await Promise.all([
    query<{ name: string; short_name: string; campus_name: string | null; is_primary: boolean; status: string }>(
      `select uni.name, uni.short_name, c.name as campus_name, su.is_primary, su.status
         from student_universities su join universities uni on uni.id = su.university_id
         left join campuses c on c.id = su.campus_id
        where su.student_id = $1 order by su.is_primary desc, uni.name`,
      [student.id],
    ),
    query<{ id: string; booking_ref: string; status: string; total_minor: string; created_at: string; hostel_name: string }>(
      `select b.id, b.booking_ref, b.status, b.total_minor::text, b.created_at, h.name as hostel_name
         from bookings b join hostels h on h.id = b.hostel_id where b.student_id = $1 order by b.created_at desc limit 10`,
      [student.id],
    ),
    query<{ id: string; reservation_ref: string; status: string; amount_minor: string; created_at: string; hostel_name: string }>(
      `select r.id, r.reservation_ref, r.status, r.amount_minor::text, r.created_at, h.name as hostel_name
         from reservations r join hostels h on h.id = r.hostel_id where r.student_id = $1 order by r.created_at desc limit 10`,
      [student.id],
    ),
    query<{ ambassador_ref: string; signed_up_at: string }>(
      `select a.ambassador_ref, r.signed_up_at from referrals r join ambassadors a on a.user_id = r.ambassador_id
        where r.student_id = $1`,
      [student.id],
    ),
    query<{ id: string; ticket_ref: string; subject: string; status: string; created_at: string }>(
      "select id, ticket_ref, subject, status, created_at from support_tickets where user_id = $1 order by created_at desc limit 5",
      [student.id],
    ),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/students", label: "Students" }, { label: student.full_name }]} />
      <PageHeader
        eyebrow={student.student_ref ?? "Student"}
        title={student.full_name}
        description={`${student.email} · ${student.phone ?? "no phone"} · joined ${formatDate(student.created_at)}`}
        actions={<Badge status={student.status} label={student.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Academic profile</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Admission status", value: student.admission_status.replace(/_/g, " ") + (student.admission_status_updated_at ? ` (updated ${formatDate(student.admission_status_updated_at)})` : "") },
                  { label: "Educational stage", value: student.educational_stage?.replace(/_/g, " ") ?? "Not set" },
                  { label: "Programme", value: student.programme_of_study ?? "Not set" },
                  { label: "Academic year", value: student.expected_academic_year ?? "Not set" },
                  { label: "Arrival", value: student.expected_arrival_date ? formatDate(student.expected_arrival_date) : "Not set" },
                  { label: "Email verified", value: student.email_verified_at ? formatDateTime(student.email_verified_at) : "No" },
                ]}
              />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-ink-950">Universities</h3>
            {universities.length === 0 ? (
              <p className="mt-1 text-sm text-ink-500">No universities recorded.</p>
            ) : (
              <ul className="mt-1 space-y-1 text-sm">
                {universities.map((university) => (
                  <li key={university.name} className="flex flex-wrap items-center gap-2">
                    <span>{university.name} ({university.short_name})</span>
                    {university.campus_name && <span className="text-xs text-ink-500">· {university.campus_name}</span>}
                    {university.is_primary && <span className="text-[11px] font-medium text-flame-700">primary</span>}
                    <span className="text-[11px] text-ink-400">({university.status})</span>
                  </li>
                ))}
              </ul>
            )}
            {referrals.length > 0 && (
              <p className="mt-3 text-xs text-ink-500">Referred by <span className="font-mono">{referrals[0].ambassador_ref}</span> on {formatDate(referrals[0].signed_up_at)}</p>
            )}
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>Activity</h2>
            <h3 className="mt-3 text-sm font-semibold text-ink-950">Bookings</h3>
            {bookings.length === 0 ? <p className="text-sm text-ink-500">No bookings.</p> : (
              <table className={`${ui.table} mt-1`}>
                <tbody>
                  {bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className={ui.td}><span className="font-mono text-xs">{booking.booking_ref}</span></td>
                      <td className={ui.td}>{booking.hostel_name}</td>
                      <td className={ui.td}>{formatMoney(Number(booking.total_minor))}</td>
                      <td className={ui.td}><Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status] ?? booking.status} /></td>
                      <td className={ui.td}><a href={`/admin/bookings/${booking.id}`} className="text-xs text-flame-700 hover:underline">Open</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <h3 className="mt-4 text-sm font-semibold text-ink-950">Reservations</h3>
            {reservations.length === 0 ? <p className="text-sm text-ink-500">No reservations.</p> : (
              <table className={`${ui.table} mt-1`}>
                <tbody>
                  {reservations.map((reservation) => (
                    <tr key={reservation.id}>
                      <td className={ui.td}><span className="font-mono text-xs">{reservation.reservation_ref}</span></td>
                      <td className={ui.td}>{reservation.hostel_name}</td>
                      <td className={ui.td}>{formatMoney(Number(reservation.amount_minor))}</td>
                      <td className={ui.td}><Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status] ?? reservation.status} /></td>
                      <td className={ui.td}><a href={`/admin/reservations/${reservation.id}`} className="text-xs text-flame-700 hover:underline">Open</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tickets.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink-950">Recent support tickets</h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {tickets.map((ticket) => (
                    <li key={ticket.id}>
                      <a href={`/admin/support/${ticket.id}`} className="text-flame-700 hover:underline">{ticket.ticket_ref}</a>{" "}
                      {ticket.subject} <span className="text-xs text-ink-400">({ticket.status})</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          {staff.role === "admin" ? (
            <AccountAction userId={student.id} status={student.status} role="student" />
          ) : (
            <section className={ui.card}>
              <h2 className={ui.h3}>Account actions</h2>
              <p className={`${ui.body} mt-1`}>Suspending an account is an administrator action. Raise it with an administrator.</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
