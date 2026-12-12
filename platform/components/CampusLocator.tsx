import Link from "next/link";

/**
 * A campus locator that never renders as an empty box.
 *
 * The live OpenStreetMap embed is loaded lazily and is not always reachable
 * (a locked-down network, a blocked domain, a browser with third-party frames
 * disabled). This panel sits behind it: it always shows the campus, its
 * coordinates and a way out to a full map, so the space carries information
 * even when the embed cannot paint.
 */
export function CampusLocator({
  name,
  address,
  latitude,
  longitude,
  hostelCount,
  href,
}: {
  name: string;
  address: string | null;
  latitude: string;
  longitude: string;
  hostelCount: number;
  href: string;
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const mapHref = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`;

  return (
    <div className="relative flex h-full min-h-52 flex-col justify-between overflow-hidden border border-line bg-ink-950 p-4 text-paper">
      {/* A quiet navigation grid, drawn rather than fetched. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #f4f1ec 1px, transparent 1px), linear-gradient(to bottom, #f4f1ec 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />
      {/* A pin, centred on the grid. */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <span className="block h-3 w-3 rounded-full bg-flame-700 ring-8 ring-flame-700/20" />
      </div>

      <div className="relative">
        <p className="text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-paper/40">Campus location</p>
        <p className="mt-1.5 text-sm font-semibold leading-snug text-paper">{name}</p>
        {address && <p className="mt-0.5 text-[11px] leading-relaxed text-paper/50">{address}</p>}
      </div>

      <div className="relative mt-4 flex items-end justify-between gap-3">
        <div className="font-mono text-[11px] tabular-nums text-paper/45">
          {lat.toFixed(4)}, {lng.toFixed(4)}
        </div>
        <Link
          href={href}
          className="arrow-link shrink-0 text-[11px] font-semibold uppercase tracking-[0.1em] text-flame-100 hover:text-flame-600"
        >
          {hostelCount} hostel{hostelCount === 1 ? "" : "s"}
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>

      <a
        href={mapHref}
        target="_blank"
        rel="noreferrer noopener"
        className="relative mt-3 inline-flex w-fit items-center gap-1.5 border-b border-white/25 pb-0.5 text-[11px] text-paper/60 hover:border-flame-700 hover:text-paper"
      >
        Open in a full map
      </a>
    </div>
  );
}
