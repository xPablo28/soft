import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { queryOne, query } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, ui } from "@/lib/ui";
import { ExtensionRequestForm } from "@/components/ExtensionRequestForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reservation" };

const PACKAGE_LABELS: Record<string, string> = { one_week: "1 week", two_weeks: "2 weeks", one_month: "1 month" };

export default async function ReservationDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["student"]);
  const { id } = await params;

  const reservation = await queryOne<{
    id: string;
    reservation_ref: string;
    status: string;
    package_code: string;
    package_days: number;
    amount_minor: string;
    start_date: string;
    expiry_date: string;
    manager_confirmation: string;
    manager_rejection_reason: string | null;
    allocation_type: string | null;
    allocated_room_number: string | null;
    extension_count: number;
    created_at: string;
    hostel_id: string;
    hostel_name: string;
    hostel_slug: string;
    hostel_is_demo: boolean;
    hostel_area: string;
    campus_name: string | null;
    university_name: string | null;
    category_name: string;
    category_occupancy: number;
    manager_business: string | null;
    payment_ref: string | null;
    payment_status: string | null;
  }>(
    `select r.id, r.reservation_ref, r.status, r.package_code, r.package_days, r.amount_minor::text,
            r.start_date::text, r.expiry_date::text, r.manager_confirmation, r.manager_rejection_reason,
            r.allocation_type, r.allocated_room_number, r.extension_count, r.created_at,
            h.id as hostel_id, h.name as hostel_name, h.slug as hostel_slug, h.area as hostel_area, h.is_demo as hostel_is_demo,
            c.name as campus_name, u.name as university_name,
            rc.name as category_name, rc.occupancy as category_occupancy,
            hm.business_name as manager_business,
            p.transaction_ref as payment_ref, p.status as payment_status
       from reservations r
       join hostels h on h.id = r.hostel_id
       left join campuses c on c.id = h.campus_id
       left join universities u on u.id = c.university_id
       join room_categories rc on rc.id = r.room_category_id
       left join hostel_managers hm on hm.user_id = h.manager_id
       left join payments p on p.id = r.payment_id
      where r.id = $1 and r.student_id = $2`,
    [id, user.id],
  );
  if (!reservation) notFound();

  const [extensions, messages] = await Promise.all([
    query<{
      id: string;
      requested_days: number;
      status: string;
      previous_expiry_date: string;
      new_expiry_date: string | null;
      created_at: string;
      reason: string | null;
    }>(
      `select id, requested_days, status, previous_expiry_date::text, new_expiry_date::text, created_at, reason
         from reservation_extensions where reservation_id = $1 order by created_at desc`,
      [reservation.id],
    ),
    query<{ id: string; subject: string; last_message_at: string; status: string }>(
      "select id, subject, last_message_at, status from message_threads where reservation_id = $1 order by last_message_at desc",
      [reservation.id],
    ),
  ]);

  const daysLeft = Math.ceil((new Date(reservation.expiry_date).getTime() - Date.now()) / 86_400_000);
  const confirmed = reservation.manager_confirmation === "confirmed";
  const canExtend =
    !reservation.hostel_is_demo &&
    ["allocation_confirmed", "accommodation_ready", "active"].includes(reservation.status) &&
    daysLeft > 0;

  if (reservation.status === "pending_payment" && reservation.payment_ref) {
    return (
      <div className="space-y-4">
        <Breadcrumbs items={[{ href: "/student", label: "Dashboard" }, { href: "/student/reservations", label: "Reservations" }, { label: reservation.reservation_ref }]} />
        {reservation.hostel_is_demo && (
          <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
            <strong>DEMO RECORD — NOT A REAL RESERVATION.</strong> No money was collected and no actual room is guaranteed.
          </div>
        )}
        <div className={ui.banner}>
          <p className="font-semibold text-ink-950">
            {reservation.hostel_is_demo ? "Demo checkout not completed" : "Payment not completed"}
          </p>
          <p className="mt-1">
            {reservation.hostel_is_demo
              ? "This is a presentation-only simulation. No fee has been collected and no real room is reserved."
              : "This reservation is waiting for the reservation fee. It is not visible to the hostel until payment is verified."}
          </p>
          <Link href={`/pay/return?reference=${reservation.payment_ref}`} className={`${ui.btn} mt-3`}>
            {reservation.hostel_is_demo ? "Return to demo checkout" : "Check payment status"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { href: "/student", label: "Dashboard" },
          { href: "/student/reservations", label: "Reservations" },
          { label: reservation.reservation_ref },
        ]}
      />
      <PageHeader
        eyebrow={reservation.reservation_ref}
        title={reservation.hostel_name}
        description={`${PACKAGE_LABELS[reservation.package_code] ?? reservation.package_code} reservation · ${reservation.category_name} · ${reservation.hostel_area}`}
        actions={<Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status]} />}
      />

      {reservation.hostel_is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>DEMO RECORD — NOT A REAL RESERVATION.</strong> No fee was collected; no real room, admission or accommodation is guaranteed.
        </div>
      )}

      {!confirmed && ["awaiting_manager"].includes(reservation.status) && (
        <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <span className="font-semibold">Awaiting the hostel&apos;s confirmation.</span> The manager has been asked to
          confirm the room allocation. This reservation is not yet confirmed, and no accommodation is guaranteed
          until they do.
        </div>
      )}

      {!reservation.hostel_is_demo && daysLeft <= 7 && daysLeft > 0 && confirmed && (
        <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-sm text-amber-ink">
          <span className="font-semibold">
            Expires in {daysLeft} day{daysLeft === 1 ? "" : "s"}.
          </span>{" "}
          Request an extension below if you still need the room while your admission is decided.
        </div>
      )}

      {reservation.status === "rejected" && (
        <div className={ui.bannerError}>
          <p className="font-semibold">The hostel could not confirm this allocation.</p>
          {reservation.manager_rejection_reason && <p className="mt-1">{reservation.manager_rejection_reason}</p>}
          <p className="mt-1">
            {reservation.hostel_is_demo
              ? "This is a presentation-only record. No fee was collected and no refund or accommodation is involved."
              : <>This case is reviewed by our team. The reservation fee is refunded where the hostel cannot honour the reservation.{" "}<Link href="/student/support" className="underline underline-offset-2">Contact support</Link></>}
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Reservation details</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Reservation reference", value: <span className="font-mono text-xs">{reservation.reservation_ref}</span> },
                  { label: "Hostel", value: <Link href={`/hostels/${reservation.hostel_slug}`} className="text-flame-700 hover:underline">{reservation.hostel_name}</Link> },
                  { label: "University", value: reservation.university_name ?? "—" },
                  { label: "Campus", value: reservation.campus_name ?? "—" },
                  { label: "Room category", value: `${reservation.category_name} · sleeps ${reservation.category_occupancy}` },
                  { label: "Allocated room", value: reservation.allocated_room_number ?? (confirmed ? "Room-category allocation" : "Not yet allocated") },
                  { label: "Package", value: `${PACKAGE_LABELS[reservation.package_code]} (${reservation.package_days} days)` },
                  { label: reservation.hostel_is_demo ? "Illustrative fee — not paid" : "Amount paid", value: <span className="font-semibold">{formatMoney(Number(reservation.amount_minor))}</span> },
                  { label: "Reservation start", value: formatDate(reservation.start_date) },
                  { label: "Expiry date", value: formatDate(reservation.expiry_date) },
                  { label: "Manager confirmation", value: confirmed ? `Confirmed ${formatDateTime(reservation.created_at)}` : "Pending" },
                  { label: "Extensions", value: String(reservation.extension_count) },
                  { label: "Payment", value: reservation.payment_ref ? (
                    <span>
                      <span className="font-mono text-xs">{reservation.payment_ref}</span>
                      {reservation.payment_status === "paid" && (
                        <Link href={`/student/transactions`} className="ml-2 text-flame-700 hover:underline">Receipt</Link>
                      )}
                    </span>
                  ) : "—" },
                ]}
              />
            </div>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>Extension history</h2>
            {extensions.length === 0 ? (
              <p className={`${ui.body} mt-2`}>
                No extensions requested. Reservations do not extend automatically; request one before the expiry date.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {extensions.map((extension) => (
                  <li key={extension.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm text-ink-900">+{extension.requested_days} days requested</p>
                      <p className="text-xs text-ink-500">
                        From {formatDate(extension.previous_expiry_date)}
                        {extension.new_expiry_date ? ` to ${formatDate(extension.new_expiry_date)}` : ""} ·{" "}
                        {formatDate(extension.created_at)}
                      </p>
                      {extension.reason && <p className="mt-0.5 text-xs text-ink-600">{extension.reason}</p>}
                    </div>
                    <Badge status={extension.status} label={extension.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          {canExtend && <ExtensionRequestForm reservationId={reservation.id} expiryDate={reservation.expiry_date} />}

          <section className={ui.card}>
            <h2 className={ui.h3}>Messages with the hostel</h2>
            {messages.length === 0 ? (
              <p className={`${ui.body} mt-1.5`}>
                No messages yet. Use messaging to coordinate arrival details without sharing your phone number.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {messages.map((thread) => (
                  <li key={thread.id}>
                    <Link href={`/messages/${thread.id}`} className="flex items-center justify-between gap-2 text-sm text-flame-700 hover:underline">
                      {thread.subject}
                      <span className="text-[11px] text-ink-500">{formatDate(thread.last_message_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/messages/new?reservation=${reservation.id}`} className={`${ui.btnSecondary} mt-3 w-full`}>
              Message the hostel
            </Link>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h3}>If your university changes</h2>
            <p className={`${ui.body} mt-1.5`}>
              {reservation.hostel_is_demo
                ? "This presentation record has no effect on your admission, accommodation or finances."
                : "Update your admission status in your profile, then open a support case. Our team applies the reservation terms to your case, including a transfer or refund where the published policy allows it."}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <Link href="/student/profile" className={ui.btnSecondary}>Update admission status</Link>
              <Link href="/student/support" className={ui.btnSecondary}>Open a support case</Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
