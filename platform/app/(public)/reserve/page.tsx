import Link from "next/link";
import { query } from "@/lib/db";
import { getBrand } from "@/lib/settings";
import { RESERVATION_PACKAGES } from "@/lib/areas";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/ui";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reserving a room in advance" };

export default async function ReserveLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ university?: string }>;
}) {
  const { university } = await searchParams;
  const brand = await getBrand();
  const universities = await query<{
    id: string;
    name: string;
    short_name: string | null;
    city: string;
    hostel_count: string;
  }>(
    `select u.id, u.name, u.short_name, u.city,
            (select count(*) from hostels h join campuses c on c.id = h.campus_id
              where c.university_id = u.id and h.status = 'approved')::text as hostel_count
       from universities u where u.is_active order by u.name`,
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Advance reservation"
        title="Hold a room while you wait for admission"
        description="If you have applied to a university and are still waiting for your admission decision, you can hold a room near your preferred campus now. Reservations are arranged with our team, which confirms the room with the hostel before anything is paid."
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        {RESERVATION_PACKAGES.map((pkg) => (
          <article
            key={pkg.code}
            className={`relative border p-5 ${pkg.recommended ? "border-flame-600 bg-flame-50/40" : "border-line bg-surface"}`}
          >
            {pkg.recommended && (
              <span className="absolute -top-2.5 left-4 rounded-sm bg-flame-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Best value
              </span>
            )}
            <p className="text-sm font-medium text-ink-700">{pkg.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-ink-950">{formatMoney(pkg.amountMinor)}</p>
            <p className={`${ui.body} mt-2`}>
              {pkg.code === "one_week"
                ? "A short hold while a decision is imminent."
                : pkg.code === "two_weeks"
                  ? "Covers most admission decision windows."
                  : "The longest hold, for a later academic year."}
            </p>
            <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-600">
              Reservation fee only. Room rent is paid separately if you accept the accommodation. The hostel manager
              confirms the room allocation before the reservation is confirmed.
            </p>
          </article>
        ))}
      </section>

      <section className="mt-6 border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className={ui.h3}>Ask us to hold a room</h2>
            <p className={`${ui.body} mt-1 max-w-2xl`}>
              Tell us the university, the room category and which package you want. Our team checks the room with the
              hostel, confirms the total with you, and only then takes the reservation fee.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/support" className={ui.btn}>
              Start a request
            </Link>
            <p className={ui.meta}>
              or email{" "}
              <a href={`mailto:${brand.support_email}`} className="text-flame-700 underline underline-offset-2">
                {brand.support_email}
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className={ui.h2}>Browse hostels by university</h2>
        <p className={`${ui.body} mt-1`}>
          These are the rooms you could hold, campus by campus. The hostel pages show what is free right now.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {universities.map((item) => (
            <Link
              key={item.id}
              href={`/hostels?university=${item.id}`}
              className="flex items-center justify-between gap-3 border border-line bg-surface p-4 hover:border-flame-600"
            >
              <div>
                <p className="text-sm font-semibold text-ink-950">{item.name}</p>
                <p className="text-xs text-ink-500">
                  {item.city} · {item.hostel_count} hostel{Number(item.hostel_count) === 1 ? "" : "s"}
                </p>
              </div>
              <span className="text-sm font-medium text-flame-700">View hostels →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8 grid gap-6 border-t border-line pt-6 lg:grid-cols-2">
        <div>
          <h2 className={ui.h2}>How a reservation works</h2>
          <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-700">
            <li>
              <span className="font-semibold text-ink-950">1.</span> Send us your university, hostel and room
              category.
            </li>
            <li>
              <span className="font-semibold text-ink-950">2.</span> Choose 1 week, 2 weeks or 1 month and read the
              reservation terms.
            </li>
            <li>
              <span className="font-semibold text-ink-950">3.</span> Pay the reservation fee. Payment is verified on our
              server, never from the browser.
            </li>
            <li>
              <span className="font-semibold text-ink-950">4.</span> The hostel manager confirms that a room has been
              allocated to you.
            </li>
            <li>
              <span className="font-semibold text-ink-950">5.</span> Track the reservation in your dashboard until it
              expires, and request an extension if you need longer.
            </li>
          </ol>
        </div>
        <div>
          <h2 className={ui.h2}>What it does not do</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-700">
            <li>A reservation does not guarantee admission to any university.</li>
            <li>It does not reserve a place at a particular university, only a room near it.</li>
            <li>
              The fee is not advance rent. If you take the room, rent is paid separately under the booking terms.
            </li>
            <li>
              Fees are non-refundable after the hostel confirms, except where the platform or hostel fails to provide
              the room, a duplicate payment occurs, or a transaction is fraudulent.{" "}
              <Link href="/legal/reservation-policy" className="text-flame-700 underline underline-offset-2">
                Read the full policy
              </Link>
              .
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
