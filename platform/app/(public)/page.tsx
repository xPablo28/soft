import Link from "next/link";
import { query } from "@/lib/db";
import { formatMoneyShort } from "@/lib/money";
import { HomeSearch } from "@/components/HomeSearch";
import { HeroScene } from "@/components/HeroScene";
import { SUPPORT_LINE } from "@/lib/support-line";

export const dynamic = "force-dynamic";

type FeaturedHostel = {
  slug: string;
  name: string;
  is_demo: boolean;
  area: string;
  city: string;
  distance_from_campus_km: string | null;
  starting_price_minor: string | null;
  campus_name: string | null;
  photo_id: string | null;
};

export default async function HomePage() {
  const [universities, hostels, roomCount] = await Promise.all([
    query<{ id: string; name: string; short_name: string | null; city: string; campus_count: string }>(
      `select u.id, u.name, u.short_name, u.city, count(c.id)::text as campus_count
         from universities u left join campuses c on c.university_id = u.id and c.is_active
        where u.is_active
        group by u.id order by u.name`,
    ),
    query<FeaturedHostel>(
      `select h.slug, h.name, h.is_demo, h.area, h.city, h.distance_from_campus_km,
              (select min(rc.price_minor)::text from room_categories rc
                where rc.hostel_id = h.id and rc.is_active and rc.available_rooms > 0) as starting_price_minor,
              c.name as campus_name,
              (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order limit 1) as photo_id
         from hostels h
         left join campuses c on c.id = h.campus_id
         left join universities u on u.id = c.university_id
        where h.status = 'approved'
        order by h.approved_at desc nulls last
        limit 6`,
    ),
    query<{ count: string }>(
      `select coalesce(sum(rc.available_rooms), 0)::text as count
         from room_categories rc join hostels h on h.id = rc.hostel_id
        where h.status = 'approved' and h.is_demo = false and rc.is_active`,
    ),
  ]);

  const roomsAvailable = Number(roomCount[0]?.count ?? 0);

  return (
    <>
      <section className="home-hero">
        <div aria-hidden="true" className="home-hero-orbit" />
        <div className="home-hero-inner">
          <div className="home-copy reveal" data-reveal="left">
            <p className="home-kicker"><span />A better stay, closer to campus</p>
            <h1 className="home-title">
              Find a hostel
              <span>near your campus.</span>
            </h1>
            <p className="home-intro">
              Compare student hostels around Ghana. Check the rooms, prices and facilities before you decide where to stay.
            </p>

            <HomeSearch universities={universities.map(({ id, name, city }) => ({ id, name, city }))} />

            <p className="home-reserve-note">
              Waiting on an admission decision?{" "}
              <Link href="/reserve">See how reserving a room early works <ArrowRight /></Link>
            </p>

            <div className="home-assurances" aria-label="About our listings">
              <span><CheckIcon /> Listed by hostel managers</span>
              <span><CheckIcon /> Reviewed before going live</span>
            </div>
          </div>

          <div className="home-visual-reveal reveal" data-reveal="right">
            <div className="home-visual-wrap stage" data-parallax>
              <svg aria-hidden="true" className="home-route-detail" viewBox="0 0 220 170" fill="none">
                <path d="M14 150c28-48 38-5 63-39s28-58 58-47 42 9 70-47" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 7" strokeLinecap="round" />
                <circle cx="14" cy="150" r="5" fill="currentColor" />
                <circle cx="205" cy="17" r="5" fill="currentColor" />
                <circle cx="14" cy="150" r="10" stroke="currentColor" strokeOpacity=".25" />
                <circle cx="205" cy="17" r="10" stroke="currentColor" strokeOpacity=".25" />
              </svg>
              <div aria-hidden="true" className="home-visual-tag"><span /> FIND YOUR PLACE</div>
              <HeroScene
                rooms={roomsAvailable}
                photos={hostels
                  .filter((hostel): hostel is FeaturedHostel & { photo_id: string } => Boolean(hostel.photo_id))
                  .map((hostel) => ({
                    slug: hostel.slug,
                    photoId: hostel.photo_id,
                    name: hostel.name,
                    isDemo: hostel.is_demo,
                    area: hostel.area,
                    city: hostel.city,
                    distance: hostel.distance_from_campus_km,
                    price: hostel.starting_price_minor
                      ? formatMoneyShort(Number(hostel.starting_price_minor))
                      : null,
                  }))}
              />
              <p className="home-image-caption">
                <MapPinIcon /> Browse listings near Ghanaian campuses
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="home-universities" aria-labelledby="universities-title">
        <div className="home-section-inner">
          <div className="home-section-heading reveal" data-reveal>
            <div>
              <p className="home-kicker"><span />START WITH YOUR UNIVERSITY</p>
              <h2 id="universities-title">Where are you studying?</h2>
            </div>
            <Link href="/universities" className="home-text-link">
              All universities <ArrowRight />
            </Link>
          </div>

          {universities.length > 0 ? (
            <div className="home-university-grid">
              {universities.map((university) => (
                <div key={university.id} className="home-university-reveal reveal stage" data-reveal>
                  <Link
                    href={`/hostels?university=${university.id}`}
                    className="home-university-card tilt"
                    data-tilt
                    data-tilt-strength="3"
                  >
                    <span className="home-university-icon"><MapPinIcon /></span>
                    <span className="home-university-copy">
                      <span className="home-university-name">{university.short_name ?? university.name}</span>
                      <span className="home-university-detail">
                        {university.city} · {university.campus_count} campus{Number(university.campus_count) === 1 ? "" : "es"}
                      </span>
                    </span>
                    <ArrowRight />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="home-empty-note">University listings are being updated. Please check again soon.</p>
          )}
        </div>
      </section>

      <section className="home-hostels" aria-labelledby="hostels-title">
        <div className="home-section-inner">
          <div className="home-section-heading reveal" data-reveal>
            <div>
              <p className="home-kicker"><span />PLACES TO EXPLORE</p>
              <h2 id="hostels-title">A few places to get you started</h2>
              <p className="home-section-intro">See what is available, what it costs and how far it is from campus.</p>
            </div>
            <Link href="/hostels" className="home-text-link">
              Browse all hostels <ArrowRight />
            </Link>
          </div>

          {hostels.length === 0 ? (
            <div className="home-empty-state">
              <h3>No hostels are listed yet</h3>
              <p>Hostels appear here after a manager submits a listing and our team checks it.</p>
              <Link href="/register?role=manager" className="home-button home-button-dark">List your hostel</Link>
            </div>
          ) : (
            <div className="home-hostel-grid">
              {hostels.map((hostel) => (
                <div key={hostel.slug} className="home-hostel-reveal reveal stage" data-reveal>
                  <Link
                    href={`/hostels/${hostel.slug}`}
                    className="home-hostel-card tilt"
                    data-tilt
                    data-tilt-strength="4"
                  >
                    <span className="home-hostel-photo">
                      {hostel.photo_id ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/hostels/photo/${hostel.photo_id}?v=2`}
                          alt={`${hostel.name} in ${hostel.area}`}
                          loading="lazy"
                        />
                      ) : (
                        <span className="home-photo-placeholder"><MapPinIcon /> Photo coming soon</span>
                      )}
                      <span className={`home-verified ${hostel.is_demo ? "home-demo-badge" : ""}`}>
                        {hostel.is_demo ? "DEMO listing" : <><CheckIcon /> Reviewed</>}
                      </span>
                    </span>
                    <span className="home-hostel-info">
                      <span className="home-hostel-title-row">
                        <span className="home-hostel-name">{hostel.name}</span>
                        <ArrowRight />
                      </span>
                      <span className="home-hostel-location">
                        <MapPinIcon /> {hostel.area}, {hostel.city}
                        {hostel.campus_name ? ` · ${hostel.distance_from_campus_km ?? "—"} km to campus` : ""}
                      </span>
                      <span className="home-hostel-price">
                        {hostel.starting_price_minor
                          ? <><strong>{formatMoneyShort(Number(hostel.starting_price_minor))}</strong><span>{hostel.is_demo ? "illustrative amount / year" : "per room / year"}</span></>
                          : <span>No rooms currently available</span>}
                      </span>
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="home-how" aria-labelledby="how-title">
        <div className="home-section-inner">
          <div className="home-section-heading home-how-heading reveal" data-reveal>
            <div>
              <p className="home-kicker"><span />NO GUESSWORK</p>
              <h2 id="how-title">From search to move-in</h2>
            </div>
            <p className="home-section-intro">Know what happens at every step, before you pay.</p>
          </div>
          <div className="home-steps">
            <div className="home-step-reveal reveal" data-reveal>
              <article className="home-step">
                <span className="home-step-number">01</span>
                <h3>Compare your options</h3>
                <p>Look through real photos, room prices, facilities and the distance to campus.</p>
              </article>
            </div>
            <div className="home-step-reveal reveal" data-reveal>
              <article className="home-step">
                <span className="home-step-number">02</span>
                <h3>Choose a room</h3>
                <p>The room is held for 20 minutes while your payment is verified securely.</p>
              </article>
            </div>
            <div className="home-step-reveal reveal" data-reveal>
              <article className="home-step">
                <span className="home-step-number">03</span>
                <h3>Get ready to move</h3>
                <p>Your booking details and receipt stay in your account, and the manager is notified.</p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="home-support" aria-labelledby="support-title">
        <div className="home-support-inner reveal" data-reveal="up">
          <div className="home-support-icon"><ChatIcon /></div>
          <div className="home-support-copy">
            <p className="home-kicker"><span />A REAL PERSON CAN HELP</p>
            <h2 id="support-title">Questions? Talk to our team.</h2>
            <p>Get help with a payment, booking or hostel. Our team can see the details you have already shared.</p>
          </div>
          <div className="home-support-actions">
            <Link href="/support" className="home-button home-button-light">Visit the support centre <ArrowRight /></Link>
            <a href={SUPPORT_LINE.tel} className="home-call-link">Call {SUPPORT_LINE.display}</a>
          </div>
        </div>
      </section>
    </>
  );
}

function ArrowRight() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4.5 12h15m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m4 10 4 4 8-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MapPinIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M16 8.4c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10" cy="8" r="2" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M20 11.4a7.4 7.4 0 0 1-7.5 7.4 8.6 8.6 0 0 1-3.6-.8L4 19l1.2-3.7a7 7 0 0 1-1.2-4c0-4.1 3.4-7.4 7.7-7.4s8.3 3.3 8.3 7.5Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 11h.01M12 11h.01M16 11h.01" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
