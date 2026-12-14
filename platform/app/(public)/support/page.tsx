import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { SupportForm } from "@/components/SupportForm";
import { getBrand } from "@/lib/settings";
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
    <div className="support-page">
      <div className="support-page-inner">
        <header className="support-page-heading">
          <div className="support-heading-copy">
            <p className="home-kicker"><span />WE&apos;RE HERE TO HELP</p>
            <h1>Let&apos;s sort it out.</h1>
            <p>Tell us what happened with a payment, booking, hostel or reservation. We&apos;ll help you work through it.</p>
          </div>
          <div className="support-call-card">
            <span className="support-call-label">Prefer to talk?</span>
            <a href={SUPPORT_LINE.tel} className="support-call-number">
              <PhoneIcon /> {SUPPORT_LINE.display}
            </a>
            <span className="support-call-hours">{SUPPORT_LINE.hours}</span>
          </div>
        </header>

        <div className="support-page-grid">
          <section className="support-form-section" aria-labelledby="support-form-title">
            <div className="support-form-heading">
              <div>
                <h2 id="support-form-title">Open a support case</h2>
                <p>Sign in so we can connect your message to the right booking or payment.</p>
              </div>
              {!user && <span className="support-signin-note">Sign-in required</span>}
            </div>
            <SupportForm bookings={bookings} reservations={reservations} signedIn={Boolean(user)} />
          </section>

          <aside className="support-side" aria-label="Support information">
            <section className="support-info-card">
              <h2>Other ways to reach us</h2>
              <div className="support-info-row">
                <span className="support-info-icon"><MailIcon /></span>
                <div>
                  <span>Email</span>
                  <a href={`mailto:${brand.support_email}`}>{brand.support_email}</a>
                </div>
              </div>
              <div className="support-info-row">
                <span className="support-info-icon"><PhoneIcon /></span>
                <div>
                  <span>Phone</span>
                  <a href={SUPPORT_LINE.tel}>{SUPPORT_LINE.display}</a>
                  <small>{SUPPORT_LINE.hours}</small>
                </div>
              </div>
              <p className="support-info-footnote">You can also use the chat button at the bottom of any page.</p>
            </section>

            <section className="support-safety-card">
              <h2>Keep your account safe</h2>
              <ul>
                <li>Never share your card details, CVV or mobile money PIN.</li>
                <li>Have your transaction reference ready if you are asking about a payment.</li>
                <li>Refund requests follow the timelines in our <Link href="/legal/refunds">refund policy</Link>.</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M6.5 3.5h2l1.5 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1.5v2A2.5 2.5 0 0 1 16 18C9.9 17.6 4.4 12.1 4 6a2.5 2.5 0 0 1 2.5-2.5Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="m4.5 7 7.5 6 7.5-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
