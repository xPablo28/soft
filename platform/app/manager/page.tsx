import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { PageHeader, Stat, Badge, EmptyState } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/ui";
import { RESERVATION_STATUS_LABELS, BOOKING_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manager dashboard" };

export default async function ManagerOverview() {
  const user = await requireUser(["manager"]);

  const [hostels, reservations, bookings, compensation, verification] = await Promise.all([
    query<{ id: string; name: string; status: string; area: string; slug: string; rooms: string; available: string; is_demo: boolean }>(
      `select h.id, h.name, h.status, h.area, h.slug, h.is_demo,
              coalesce((select sum(rc.total_rooms) from room_categories rc where rc.hostel_id = h.id), 0)::text as rooms,
              coalesce((select sum(rc.available_rooms) from room_categories rc where rc.hostel_id = h.id), 0)::text as available
         from hostels h where h.manager_id = $1 order by h.created_at desc`,
      [user.id],
    ),
    query<{
      id: string;
      reservation_ref: string;
      status: string;
      manager_confirmation: string;
      package_code: string;
      expiry_date: string;
      amount_minor: string;
      compensation_minor: string;
      hostel_name: string;
      hostel_is_demo: boolean;
    }>(
      `select r.id, r.reservation_ref, r.status, r.manager_confirmation, r.package_code,
              r.expiry_date::text, r.amount_minor::text, r.manager_compensation_minor::text, h.name as hostel_name, h.is_demo as hostel_is_demo
         from reservations r join hostels h on h.id = r.hostel_id
        where h.manager_id = $1 and r.status in ('awaiting_manager','allocation_confirmed','accommodation_ready','active')
        order by r.created_at desc`,
      [user.id],
    ),
    query<{ id: string; booking_ref: string; status: string; total_minor: string; payout_minor: string; hostel_name: string; accommodation_start: string; hostel_is_demo: boolean }>(
      `select b.id, b.booking_ref, b.status, b.total_minor::text, b.manager_payout_minor::text,
              h.name as hostel_name, h.is_demo as hostel_is_demo, b.accommodation_start::text
         from bookings b join hostels h on h.id = b.hostel_id
        where h.manager_id = $1 and b.status in ('confirmed','checked_in')
        order by b.created_at desc limit 10`,
      [user.id],
    ),
    queryOne<{ pending: string; eligible: string; paid: string }>(
      `select
         coalesce(sum(case when mc.status = 'pending' then mc.amount_minor end), 0)::text as pending,
         coalesce(sum(case when mc.status in ('eligible','approved') then mc.amount_minor end), 0)::text as eligible,
         coalesce(sum(case when mc.status = 'paid' then mc.amount_minor end), 0)::text as paid
       from manager_compensations mc
       join hostels h on h.id = mc.hostel_id
       join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
      where mc.manager_id = $1 and h.is_demo = false`,
      [user.id],
    ),
    queryOne<{ verification_status: string }>("select verification_status from hostel_managers where user_id = $1", [user.id]),
  ]);

  const pendingDecisions = reservations.filter((item) => item.manager_confirmation === "pending");
  const totalRooms = hostels.reduce((sum, item) => sum + Number(item.rooms), 0);
  const availableRooms = hostels.reduce((sum, item) => sum + Number(item.available), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={user.manager_ref ?? "Hostel manager"}
        title="Overview"
        description="Your listings, reservation decisions and settlements."
        actions={<Link href="/manager/hostels/new" className={ui.btn}>Add a hostel</Link>}
      />

      {verification?.verification_status !== "verified" && (
        <div className={ui.banner}>
          <span className="font-semibold text-ink-950">Account verification is pending.</span> You can create listings
          and submit them; they become visible to students after our team approves them. Contact support if you have
          not heard within two working days.
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Hostels" value={String(hostels.length)} hint={`${hostels.filter((h) => h.status === "approved").length} approved`} />
        <Stat label="Rooms" value={String(totalRooms)} hint={`${availableRooms} available now`} />
        <Stat label="Reservations to decide" value={String(pendingDecisions.length)} hint="Awaiting your allocation decision" emphasis={pendingDecisions.length > 0} />
        <Stat
          label="Compensation eligible"
          value={formatMoney(Number(compensation?.eligible ?? 0))}
          hint={`${formatMoney(Number(compensation?.paid ?? 0))} paid to date`}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section>
          <div className="flex items-center justify-between">
            <h2 className={ui.h2}>Reservations</h2>
            <Link href="/manager/reservations" className="text-sm font-medium text-flame-700 hover:underline">All reservations</Link>
          </div>
          <div className="mt-3">
            {reservations.length === 0 ? (
              <EmptyState title="No active reservations" description="Real reservations appear here after payment. Clearly labelled demo reservations are simulations with no fee or real room hold." />
            ) : (
              <ul className="divide-y divide-line border border-line bg-surface">
                {reservations.slice(0, 6).map((reservation) => (
                  <li key={reservation.id}>
                    <Link href={`/manager/reservations/${reservation.id}`} className="flex items-start justify-between gap-3 p-4 hover:bg-paper">
                      <div>
                        <p className="text-sm font-semibold text-ink-950">
                          {reservation.hostel_name}
                          {reservation.hostel_is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                        </p>
                        <p className="text-xs text-ink-500">
                          {reservation.reservation_ref} · {reservation.package_code.replace(/_/g, " ")} · expires {formatDate(reservation.expiry_date)}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge status={reservation.status} label={RESERVATION_STATUS_LABELS[reservation.status]} />
                        {reservation.manager_confirmation === "pending" && (
                          <p className="mt-1 text-[11px] font-medium text-amber-ink">Decision needed</p>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between">
            <h2 className={ui.h2}>Recent bookings</h2>
            <Link href="/manager/bookings" className="text-sm font-medium text-flame-700 hover:underline">All bookings</Link>
          </div>
          <div className="mt-3">
            {bookings.length === 0 ? (
              <EmptyState title="No confirmed bookings" description="Real paid bookings appear here with the amount payable after settlement. Demo bookings, when present, are marked and have no payout." />
            ) : (
              <ul className="divide-y divide-line border border-line bg-surface">
                {bookings.map((booking) => (
                  <li key={booking.id}>
                    <Link href={`/manager/bookings/${booking.id}`} className="flex items-start justify-between gap-3 p-4 hover:bg-paper">
                      <div>
                        <p className="text-sm font-semibold text-ink-950">{booking.hostel_name}</p>
                        <p className="text-xs text-ink-500">{booking.booking_ref} · move-in {formatDate(booking.accommodation_start)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-ink-900">
                          {booking.hostel_is_demo ? "Demo — no payout" : formatMoney(Number(booking.payout_minor))}
                        </p>
                        {booking.hostel_is_demo && <p className="text-[11px] text-amber-ink">Illustrative price: {formatMoney(Number(booking.total_minor))} · not paid</p>}
                        <Badge status={booking.status} label={BOOKING_STATUS_LABELS[booking.status]} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h3}>My hostels</h2>
            {hostels.length === 0 ? (
              <p className={`${ui.body} mt-1.5`}>No hostels yet. Add one to start receiving reservations.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {hostels.map((hostel) => (
                  <li key={hostel.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <p className="text-sm font-medium text-ink-900">
                        {hostel.name}
                        {hostel.is_demo && <span className="ml-2"><Badge status="draft" label="DEMO" /></span>}
                      </p>
                      <p className="text-xs text-ink-500">{hostel.area} · {hostel.available} of {hostel.rooms} rooms free</p>
                    </div>
                    <Badge status={hostel.status} label={hostel.status} />
                  </li>
                ))}
              </ul>
            )}
            <Link href="/manager/hostels" className={`${ui.btnSecondary} mt-3 w-full`}>Manage hostels</Link>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h3}>Compensation</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink-500">Pending</dt><dd>{formatMoney(Number(compensation?.pending ?? 0))}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-500">Eligible</dt><dd>{formatMoney(Number(compensation?.eligible ?? 0))}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-500">Paid</dt><dd>{formatMoney(Number(compensation?.paid ?? 0))}</dd></div>
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              Only one-month reservations create the GH₵140 compensation, and it becomes eligible after you confirm and
              commit the room for the full period.
            </p>
            <Link href="/manager/compensation" className={`${ui.btnSecondary} mt-3 w-full`}>View compensation</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
