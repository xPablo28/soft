import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { SupportForm } from "@/components/SupportForm";
import { getBrand } from "@/lib/settings";
import { ui } from "@/lib/ui";
import { SUPPORT_LINE } from "@/lib/support-line";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support centre" };

export default async function SupportCentrePage() {
  const [user, brand] = await Promise.all([currentUser(), getBrand()]);
  const bookings = user
    ? await query<{ id: string; label: string }>(
        "select id, booking_ref as label from bookings where student_id = $1 order by created_at desc limit 20",
        [user.id],
      )
    : [];
  const reservations = user
    ? await query<{ id: string; label: string }>(
        "select id, reservation_ref as label from reservations where student_id = $1 order by created_at desc limit 20",
        [user.id],
      )
    : [];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Help"
        title="Support centre"
        description="Report a payment problem, a hostel issue or a reservation change. Cases are handled by platform staff, and every case has a reference and an audit trail."
      />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <SupportForm bookings={bookings} reservations={reservations} signedIn={Boolean(user)} />
        <aside className="space-y-4 text-sm">
          <div className="border border-flame-600/40 bg-flame-50/40 p-4">
            <h2 className={ui.h3}>Call the support line</h2>
            <a
              href={SUPPORT_LINE.tel}
              className="mt-1 inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-flame-800 hover:text-flame-700"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path d="M4 5c0-.6.4-1 1-1h3l1.5 4-2 1.5a12 12 0 005 5L14 12.5 18 14v3a1 1 0 01-1 1A14 14 0 014 5z" strokeLinejoin="round" />
              </svg>
              {SUPPORT_LINE.display}
            </a>
            <p className="mt-1 text-xs text-ink-600">{SUPPORT_LINE.hours}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              Or use the chat button at the bottom of any page. Phone numbers and emails cannot be posted in
              tickets or messages — keep the conversation on the platform.
            </p>
          </div>
          <div className="border border-line bg-surface p-4">
            <h2 className={ui.h3}>Email</h2>
            <p className={`${ui.body} mt-1`}>{brand.support_email}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              Signed-in students see case updates in their dashboard. Keep your transaction reference ready.
            </p>
          </div>
          <div className="border border-line bg-surface p-4">
            <h2 className={ui.h3}>Before you open a case</h2>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-600">
              <li>Check the payment status on the transaction in your dashboard.</li>
              <li>Never share your card number, CVV or mobile money PIN with anyone.</li>
              <li>Report refund requests within the period in the refund policy.</li>
            </ul>
          </div>
          {!user && (
            <Link href="/login?next=/support" className={`${ui.btn} w-full`}>
              Sign in to open a case
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
