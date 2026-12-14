import Link from "next/link";

type ScenePhoto = {
  slug: string;
  photoId: string;
  name: string;
  isDemo: boolean;
  area: string;
  city: string;
  price: string | null;
  distance: string | null;
};

/** A single, real listing photo gives the homepage a human point of focus. */
export function HeroScene({ photos, rooms }: { photos: ScenePhoto[]; rooms: number }) {
  const featured = photos[0] ?? null;

  if (!featured) {
    return (
      <div className="home-featured-empty">
        <span className="home-empty-mark" aria-hidden="true"><BuildingIcon /></span>
        <p>New places are added as hostels are reviewed.</p>
        <Link href="/hostels">Browse hostels</Link>
      </div>
    );
  }

  return (
    <article className="home-featured-card tilt" data-tilt data-tilt-strength="4">
      <Link href={`/hostels/${featured.slug}`} className="home-featured-photo-link">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/hostels/photo/${featured.photoId}?v=2`}
          alt={`${featured.name} in ${featured.area}, ${featured.city}`}
          className="home-featured-photo"
          fetchPriority="high"
        />
        <span className="home-featured-photo-shade" aria-hidden="true" />
        <span className={`home-featured-badge ${featured.isDemo ? "home-featured-badge-demo" : ""}`}>
          {featured.isDemo ? "DEMO LISTING · PRACTICE ONLY" : <><CheckIcon /> Reviewed listing</>}
        </span>
        <span className="home-featured-photo-caption">A look at one of our listed stays</span>
      </Link>

      <div className="home-featured-details">
        <div className="home-featured-main">
          <p className="home-featured-eyebrow">FEATURED PLACE</p>
          <h2><Link href={`/hostels/${featured.slug}`}>{featured.name}</Link></h2>
          <p className="home-featured-location"><MapPinIcon /> {featured.area}, {featured.city}</p>
          {featured.distance && (
            <p className="home-featured-distance">{featured.distance} km from campus</p>
          )}
        </div>
        {featured.price && (
          <div className="home-featured-price">
            <span>{featured.isDemo ? "Illustrative amount" : "From"}</span>
            <strong>{featured.price}</strong>
            <span>per room / year</span>
          </div>
        )}
      </div>

      <div className="home-featured-footer">
        <span className="home-availability"><span />{rooms} live rooms available</span>
        <Link href={`/hostels/${featured.slug}`} aria-label={`View ${featured.name}`}>
          View hostel <ArrowIcon />
        </Link>
      </div>
    </article>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3.5 10h13m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BuildingIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M8 34V12l12-7 12 7v22M5 34h30M14 16h3m6 0h3m-12 6h3m6 0h3m-12 6h3m6 0h3m-4 6V26" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
