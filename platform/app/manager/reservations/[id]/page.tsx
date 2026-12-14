import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { ReservationDecision } from "@/components/ReservationDecision";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservation decision" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

export default async function ManagerReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["manager"]);
  const { id } = await params;

  const reservation = await queryOne<{
    id: string; reservation_ref: string; status: string; package_code: string; package_days: number;
    start_date: string; expiry_date: string; amount_minor: string; platform_share_minor: string;
    manager_compensation_minor: string; compensation_status: string; manager_confirmation: string;
    manager_rejection_reason: string | null; allocation_type: string | null; allocated_room_number: string | null;
    created_at: string; student_name: string; student_ref: string | null; student_university: string | null;
    hostel_id: string; hostel_name: string; category_id: string; category_name: string; occupancy: number;
    payment_ref: string | null; payment_status: string | null; payment_channel: string | null; hostel_is_demo: boolean;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.package_days, r.start_date::text,
            r.expiry_date::text, r.amount_minor::text, r.platform_share_minor::text,
            r.manager_compensation_minor::text, r.compensation_status, r.manager_confirmation,
            r.manager_rejection_reason, r.allocation_type, r.allocated_room_number, r.created_at,
            u.full_name as student_name, sp.student_ref,
            (select string_agg(uni.short_name, ', ') from student_universities su
               join universities uni on uni.id = su.university_id where su.student_id = r.student_id) as student_university,
            h.id as hostel_id, h.name as hostel_name, h.is_demo as hostel_is_demo, rc.id as category_id, rc.name as category_name, rc.occupancy,
            p.transaction_ref as payment_ref, p.status as payment_status, p.channel as payment_channel
       from reservations r
       join hostels h on h.id = r.hostel_id
       join room_categories rc on rc.id = r.room_category_id
       join users u on u.id = r.student_id
       left join student_profiles sp on sp.user_id = r.student_id
       left join payments p on p.id = r.payment_id
      where r.id = $1 and h.manager_id = $2`,
    [id, user.id],
  );
  if (!reservation) notFound();

  const rooms = await query<{ id: string; room_number: string; status: string }>(
    `select id, room_number, status from room_inventory where room_category_id = $1 order by room_number`,
    [reservation.category_id],
  );

  const messages = await query<{ id: string; subject: string; last_message_at: string }>(
    "select id, subject, last_message_at from message_threads where reservation_id = $1 order by last_message_at desc",
    [reservation.id],
  );

  const decided = reservation.manager_confirmation !== "pending";

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/manager", label: "Dashboard" }, { href: "/manager/reservations", label: "Reservations" }, { label: reservation.reservation_ref }]} />
      <PageHeader
        eyebrow={reservation.reservation_ref}
        title={`${reservation.hostel_name} · ${reservation.category_name}`}
        description={`${PACKAGE_LABELS[reservation.package_code]} reservation · created ${formatDateTime(reservation.created_at)}`}
        actions={<Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status]} />}
      />
      {reservation.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NO PAYMENT OR COMPENSATION.</strong> This reservation is a presentation simulation only; it does not reserve a real room.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Reservation</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Student", value: <span>{reservation.student_name} <span className="text-xs text-ink-500">({reservation.student_ref})</span></span> },
                  { label: "Universities", value: reservation.student_university ?? "Not recorded" },
                  { label: "Room category", value: `${reservation.category_name} · sleeps ${reservation.occupancy}` },
                  { label: "Package", value: `${PACKAGE_LABELS[reservation.package_code]} (${reservation.package_days} days)` },
                  { label: "Reservation start", value: formatDate(reservation.start_date) },
                  { label: "Expiry date", value: formatDate(reservation.expiry_date) },
                  { label: reservation.hostel_is_demo ? "Illustrative fee — not paid" : "Student paid", value: formatMoney(Number(reservation.amount_minor)) },
                  { label: "Payment", value: reservation.payment_ref ? (
                    <span><span className="font-mono text-xs">{reservation.payment_ref}</span> · {reservation.payment_status} · {reservation.payment_channel ?? "—"}</span>
                  ) : "—" },
                  { label: "Allocated room", value: reservation.allocated_room_number ?? "Not allocated" },
                  { label: "Manager decision", value: reservation.manager_confirmation },
                ]}
              />
            </div>
          </section>

          {!decided && reservation.status === "awaiting_manager" && (
            <ReservationDecision
              reservationId={reservation.id}
              rooms={rooms}
              compensationMinor={Number(reservation.manager_compensation_minor)}
              packageCode={reservation.package_code}
              isDemo={reservation.hostel_is_demo}
            />
          )}

          {decided && (
            <section className={ui.card}>
              <h2 className={ui.h3}>Decision recorded</h2>
              <p className={`${ui.body} mt-1.5`}>
                {reservation.manager_confirmation === "confirmed"
                  ? reservation.hostel_is_demo
                    ? `You simulated an allocation decision for ${reservation.reservation_ref}. The sample room is not real accommodation and no fee or compensation is involved.`
                    : `You confirmed ${reservation.allocation_type === "specific_room" ? `room ${reservation.allocated_room_number}` : `a ${reservation.category_name} allocation`}. That room is committed for the reservation period and cannot be sold.`
                  : reservation.hostel_is_demo
                    ? `You simulated a rejection. Reason: ${reservation.manager_rejection_reason ?? "not recorded"}. No refund or finance action is required.`
                    : `You rejected this allocation. Reason: ${reservation.manager_rejection_reason ?? "not recorded"}. Platform staff review the case.`}
              </p>
              {reservation.manager_compensation_minor !== "0" && (
                <p className="mt-2 text-xs leading-relaxed text-ink-500">
                  Compensation status: {reservation.compensation_status}. The GH₵140 is payable after the reservation
                  period has been honoured in full.
                </p>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h3}>{reservation.hostel_is_demo ? "Demo amounts — no money moved" : "Your commercial terms"}</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">{reservation.hostel_is_demo ? "Illustrative fee" : "Student paid"}</dt>
                <dd>{formatMoney(Number(reservation.amount_minor))}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">{reservation.hostel_is_demo ? "Platform revenue — none" : "Platform share"}</dt>
                <dd>{formatMoney(Number(reservation.platform_share_minor))}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">{reservation.hostel_is_demo ? "Your compensation — none" : "Your compensation"}</dt>
                <dd className="font-semibold">{formatMoney(Number(reservation.manager_compensation_minor))}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              {reservation.hostel_is_demo
                ? "Presentation-only amounts. No student fee, platform revenue, manager compensation or settlement exists."
                : reservation.package_code === "one_month"
                  ? "One-month reservations carry GH₵140 compensation, payable after you confirm the allocation and honour the full period."
                  : "One-week and two-week reservations carry no manager compensation under the current arrangement."}
            </p>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h3}>Student contact</h2>
            <p className={`${ui.body} mt-1.5`}>
              Phone numbers and email addresses are withheld by default. Use platform messaging to coordinate
              arrival; contact support if you need to reach the student urgently.
            </p>
            <p className="mt-2 text-sm text-ink-700">{messages.length > 0 ? `${messages.length} conversation(s)` : "No conversations yet"}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
