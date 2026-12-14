import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { ReservationAdminActions } from "@/components/ReservationAdminActions";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservation" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

export default async function AdminReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { id } = await params;

  const reservation = await queryOne<{
    id: string; reservation_ref: string; status: string; package_code: string; package_days: number;
    amount_minor: string; platform_share_minor: string; manager_compensation_minor: string; compensation_status: string;
    start_date: string; expiry_date: string; created_at: string; manager_confirmation: string;
    manager_rejection_reason: string | null; allocation_type: string | null; allocated_room_number: string | null;
    manager_confirmed_at: string | null; extension_count: number; admission_status_at_reservation: string | null;
    student_name: string; student_email: string; student_phone: string | null; student_ref: string | null;
    hostel_name: string; hostel_id: string; manager_name: string; manager_email: string;
    category_name: string; payment_ref: string | null; payment_status: string | null; payment_id: string | null;
    hostel_is_demo: boolean;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.package_days, r.amount_minor::text,
            r.platform_share_minor::text, r.manager_compensation_minor::text, r.compensation_status,
            r.start_date::text, r.expiry_date::text, r.created_at, r.manager_confirmation,
            r.manager_rejection_reason, r.allocation_type, r.allocated_room_number, r.manager_confirmed_at,
            r.extension_count, r.admission_status_at_reservation,
            su.full_name as student_name, su.email as student_email, su.phone as student_phone, sp.student_ref,
            h.name as hostel_name, h.id as hostel_id, h.is_demo as hostel_is_demo, mu.full_name as manager_name, mu.email as manager_email,
            rc.name as category_name, p.transaction_ref as payment_ref, p.status as payment_status, p.id as payment_id
       from reservations r
       join hostels h on h.id = r.hostel_id
       join users mu on mu.id = h.manager_id
       join users su on su.id = r.student_id
       join room_categories rc on rc.id = r.room_category_id
       left join student_profiles sp on sp.user_id = r.student_id
       left join payments p on p.id = r.payment_id
      where r.id = $1`,
    [id],
  );
  if (!reservation) notFound();

  const [extensions, refunds, events] = await Promise.all([
    query<{ id: string; requested_days: number; amount_minor: string; status: string; previous_expiry_date: string; new_expiry_date: string; created_at: string }>(
      "select id, requested_days, amount_minor::text, status, previous_expiry_date::text, new_expiry_date::text, created_at from reservation_extensions where reservation_id = $1 order by created_at desc",
      [reservation.id],
    ),
    query<{ id: string; refund_ref: string; amount_minor: string; status: string; created_at: string }>(
      "select id, refund_ref, amount_minor::text, status, created_at from refunds where reservation_id = $1 order by created_at desc",
      [reservation.id],
    ),
    query<{ id: string; action: string; actor_role: string | null; created_at: string; detail: unknown }>(
      "select id, action, actor_role, created_at, detail from audit_logs where entity_type = 'reservation' and entity_id = $1 order by created_at desc limit 20",
      [reservation.id],
    ),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/reservations", label: "Reservations" }, { label: reservation.reservation_ref }]} />
      <PageHeader
        eyebrow={reservation.reservation_ref}
        title={`${reservation.hostel_name} · ${reservation.category_name}`}
        description={`${PACKAGE_LABELS[reservation.package_code]} · created ${formatDateTime(reservation.created_at)}`}
        actions={<Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status] ?? reservation.status} />}
      />
      {reservation.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NOT PAID.</strong> This reservation is a presentation simulation. It created no revenue, compensation, refund obligation or real accommodation commitment.
        </div>
      )}

      {reservation.status === "rejected" && (
        <div className="border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger-ink">
          <p className="font-semibold">This reservation was rejected by the hostel manager.</p>
          <p className="mt-1">{reservation.manager_rejection_reason ?? "No reason recorded."}</p>
          {isAdmin && (
            <p className="mt-1 text-xs">
              {reservation.hostel_is_demo
                ? "This was a presentation-only rejection. No payment was taken, so no refund decision or accommodation action is due."
                : "Decide whether the student is refunded below. The student has been told the case is under review."}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Reservation</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Student", value: `${reservation.student_name} (${reservation.student_ref ?? "—"})` },
                  { label: "Student contact", value: `${reservation.student_email} · ${reservation.student_phone ?? "no phone"}` },
                  { label: "Manager", value: `${reservation.manager_name} · ${reservation.manager_email}` },
                  { label: "Admission status at reservation", value: reservation.admission_status_at_reservation?.replace(/_/g, " ") ?? "Not recorded" },
                  { label: "Package", value: `${PACKAGE_LABELS[reservation.package_code]} (${reservation.package_days} days)` },
                  { label: "Period", value: `${formatDate(reservation.start_date)} – ${formatDate(reservation.expiry_date)}` },
                  { label: reservation.hostel_is_demo ? "Illustrative fee — not paid" : "Total paid", value: formatMoney(Number(reservation.amount_minor)) },
                  { label: "Payment", value: reservation.payment_ref ? `${reservation.payment_ref} · ${reservation.payment_status}` : "No payment" },
                  { label: "Manager decision", value: reservation.manager_confirmation },
                  { label: "Allocation", value: reservation.allocation_type ? `${reservation.allocation_type.replace(/_/g, " ")}${reservation.allocated_room_number ? ` · room ${reservation.allocated_room_number}` : ""}` : "Not decided" },
                  { label: "Confirmed at", value: reservation.manager_confirmed_at ? formatDateTime(reservation.manager_confirmed_at) : "—" },
                ]}
              />
            </div>
          </section>

          {isAdmin && (
            <section className={ui.card}>
              <h2 className={ui.h2}>{reservation.hostel_is_demo ? "Demo amounts — no revenue" : "Internal revenue split"}</h2>
              <p className="mt-1 text-xs text-ink-500">Never shown to students or managers.</p>
              <dl className="mt-2 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-ink-500">{reservation.hostel_is_demo ? "Platform revenue — none" : "Platform share"}</dt><dd>{formatMoney(Number(reservation.platform_share_minor))}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">{reservation.hostel_is_demo ? "Manager compensation — none" : "Manager compensation"}</dt><dd>{formatMoney(Number(reservation.manager_compensation_minor))} <span className="text-xs text-ink-500">({reservation.compensation_status})</span></dd></div>
              </dl>
            </section>
          )}

          <section className={ui.card}>
            <h2 className={ui.h2}>Extensions</h2>
            {extensions.length === 0 ? <p className="mt-1 text-sm text-ink-500">No extension requests.</p> : (
              <table className={`${ui.table} mt-2`}>
                <tbody>
                  {extensions.map((extension) => (
                    <tr key={extension.id}>
                      <td className={ui.td}>{extension.requested_days} days</td>
                      <td className={ui.td}>{formatMoney(Number(extension.amount_minor))}</td>
                      <td className={ui.td}>{extension.status}</td>
                      <td className={ui.td}>{formatDate(extension.previous_expiry_date)} → {formatDate(extension.new_expiry_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>History</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {events.length === 0 && <li className="text-ink-500">No recorded events.</li>}
              {events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-1.5">
                  <span><span className="font-medium text-ink-900">{event.action}</span>{event.actor_role && <span className="text-ink-500"> · {event.actor_role}</span>}</span>
                  <span className="text-xs text-ink-400">{formatDateTime(event.created_at)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-6">
          {isAdmin ? (
            <ReservationAdminActions
              reservationId={reservation.id}
              status={reservation.status}
              isDemo={reservation.hostel_is_demo}
              paymentId={reservation.payment_id}
              amountMinor={Number(reservation.amount_minor)}
              refunds={refunds.map((refund) => ({ ...refund, amount_minor: String(refund.amount_minor) }))}
            />
          ) : (
            <section className={ui.card}>
              <h2 className={ui.h3}>Refund decisions</h2>
              <p className={`${ui.body} mt-1`}>Refunds and compensation adjustments are administrator actions.</p>
            </section>
          )}
          <section className={ui.card}>
            <h2 className={ui.h3}>Hostel</h2>
            <Link href={`/admin/hostels/${reservation.hostel_id}`} className="text-sm text-flame-700 hover:underline">{reservation.hostel_name}</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
