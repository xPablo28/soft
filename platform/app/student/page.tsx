import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getStudentProfile, studentUniversities } from "@/lib/student";
import { Stat, Badge, PageHeader, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { RESERVATION_STATUS_LABELS, BOOKING_STATUS_LABELS, ADMISSION_STATUS_LABELS, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student dashboard" };

export default async function StudentOverview() {
  const user = await requireUser(["student"]);
  const [profile, universities, reservations, bookings, notifications] = await Promise.all([
    getStudentProfile(user.id),
    studentUniversities(user.id),
    query<{
      id: string;
      reservation_ref: string;
      status: string;
      package_code: string;
      expiry_date: string;
      manager_confirmation: string;
      hostel_name: string;
      amount_minor: string;
    }>(
      `select r.id, r.reservation_ref, r.status, r.package_code, r.expiry_date::text, r.manager_confirmation,
              h.name as hostel_name, r.amount_minor::text
         from reservations r join hostels h on h.id = r.hostel_id
        where r.student_id = $1 and r.status not in ('cancelled','refunded','expired')
        order by r.created_at desc limit 5`,
      [user.id],
    ),
    query<{
      id: string;
      booking_ref: string;
      status: string;
      accommodation_start: string;
      accommodation_end: string;
      total_minor: string;
      hostel_name: string;
    }>(
      `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
              b.total_minor::text, h.name as hostel_name
         from bookings b join hostels h on h.id = b.hostel_id
        where b.student_id = $1 and b.status in ('confirmed','checked_in','completed')
        order by b.created_at desc limit 4`,
      [user.id],
    ),
    query<{ id: string; title: string; body: string | null; link: string | null; created_at: string }>(
      "select id, title, body, link, created_at from notifications where user_id = $1 order by created_at desc limit 5",
      [user.id],
    ),
  ]);

  const profileIncomplete = !profile?.preferred_university_id || universities.length === 0;
  const expiringSoon = reservations.find((reservation) => {
    const days = (new Date(reservation.expiry_date).getTime() - Date.now()) / 86_400_000;
    return days <= 7 && days >= 0;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={profile?.student_ref ?? "Student"}
        title={`Welcome, ${user.full_name.split(" ")[0]}`}
        description="Your reservations, bookings and admission status in one place."
        actions={
          <Link href="/hostels" className={ui.btn}>
            Find a hostel
          </Link>
        }
      />

      {profileIncomplete && (
        <div className={ui.banner + " flex flex-wrap items-center justify-between gap-3"}>
          <p>
            <span className="font-semibold text-ink-950">Finish your academic profile.</span> Hostels near your
            university are shown first once you choose your universities.
          </p>
          <Link href="/student/profile" className={ui.btnSecondary}>
            Complete profile
          </Link>
        </div>
      )}

      {expiringSoon && (
        <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-sm text-amber-ink">
          <span className="font-semibold">Your reservation expires on {formatDate(expiringSoon.expiry_date)}.</span>{" "}
          {expiringSoon.manager_confirmation === "confirmed"
            ? "Request an extension from the reservation page before it expires."
            : "The hostel has not confirmed the allocation yet. Contact support if you have not heard from them."}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active reservations" value={String(reservations.length)} hint="Advance reservations in progress" />
        <Stat label="Confirmed bookings" value={String(bookings.length)} hint="Accommodation secured" />
        <Stat
          label="Universities"
          value={String(universities.length)}
          hint={universities.length > 0 ? universities.map((u) => u.short_name ?? u.name).join(", ") : "None selected"}
        />
        <Stat
          label="Admission status"
          value={ADMISSION_STATUS_LABELS[profile?.admission_status ?? "planning_to_apply"]}
          hint={profile?.admission_status_updated_at ? `Updated ${formatDate(profile.admission_status_updated_at)}` : undefined}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section>
          <div className="flex items-center justify-between">
            <h2 className={ui.h2}>Active reservations</h2>
            <Link href="/student/reservations" className="text-sm font-medium text-flame-700 hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-3">
            {reservations.length === 0 ? (
              <EmptyState
                title="No reservations yet"
                description="Reserve a room near your preferred university while you wait for admission. Reservation periods start at GH₵100 for one week."
                action={{ href: "/reserve", label: "Start a reservation" }}
              />
            ) : (
              <ul className="divide-y divide-line border border-line bg-surface">
                {reservations.map((reservation) => (
                  <li key={reservation.id}>
                    <Link href={`/student/reservations/${reservation.id}`} className="block p-4 hover:bg-paper">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-ink-950">{reservation.hostel_name}</p>
                          <p className="mt-0.5 text-xs text-ink-500">
                            {reservation.reservation_ref} · {reservation.package_code.replace("_", " ")} · expires{" "}
                            {formatDate(reservation.expiry_date)}
                          </p>
                        </div>
                        <span className={`${ui.badge} ${ui.badgeNeutral}`}>
                          {RESERVATION_STATUS_LABELS[reservation.status] ?? reservation.status}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between">
            <h2 className={ui.h2}>My accommodation</h2>
            <Link href="/student/bookings" className="text-sm font-medium text-flame-700 hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-3">
            {bookings.length === 0 ? (
              <EmptyState
                title="No confirmed bookings"
                description="When you book a room and payment is verified, the booking appears here with its reference and check-in details."
                action={{ href: "/hostels", label: "Browse hostels" }}
              />
            ) : (
              <ul className="divide-y divide-line border border-line bg-surface">
                {bookings.map((booking) => (
                  <li key={booking.id}>
                    <Link href={`/student/bookings/${booking.id}`} className="block p-4 hover:bg-paper">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-ink-950">{booking.hostel_name}</p>
                          <p className="mt-0.5 text-xs text-ink-500">
                            {booking.booking_ref} · {formatDate(booking.accommodation_start)} to{" "}
                            {formatDate(booking.accommodation_end)}
                          </p>
                          <p className="mt-1 text-xs text-ink-700">{formatMoney(Number(booking.total_minor))}</p>
                        </div>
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
          <section className="border border-line bg-surface p-5">
            <h2 className={ui.h3}>Academic profile</h2>
            {profile ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-ink-500">Preferred university</dt>
                  <dd className="text-ink-900">{profile.preferred_university_name ?? "Not set"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Programme</dt>
                  <dd className="text-ink-900">{profile.programme_of_study ?? "Not set"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Admission status</dt>
                  <dd className="text-ink-900">{ADMISSION_STATUS_LABELS[profile.admission_status]}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">Expected arrival</dt>
                  <dd className="text-ink-900">{formatDate(profile.expected_arrival_date)}</dd>
                </div>
              </dl>
            ) : (
              <p className={ui.body}>Your profile will appear here after you complete it.</p>
            )}
            <Link href="/student/profile" className={`${ui.btnSecondary} mt-4 w-full`}>
              Update profile
            </Link>
          </section>

          <section className="border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className={ui.h3}>Recent notifications</h2>
              <Link href="/notifications" className="text-xs font-medium text-flame-700 hover:underline">
                All
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className={ui.body + " mt-2"}>No notifications yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {notifications.map((item) => (
                  <li key={item.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                    <p className="text-sm font-medium text-ink-900">{item.title}</p>
                    {item.body && <p className="mt-0.5 text-xs leading-relaxed text-ink-600">{item.body}</p>}
                    <p className="mt-1 text-[11px] text-ink-400">{formatDate(item.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="border border-line bg-surface p-5">
            <h2 className={ui.h3}>Need help?</h2>
            <p className={`${ui.body} mt-1.5`}>
              Open a support case for payment problems, hostel issues or reservation changes. Staff see the record
              it relates to.
            </p>
            <Link href="/student/support" className={`${ui.btnSecondary} mt-3 w-full`}>
              Open a support case
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
