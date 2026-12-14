import Link from "next/link";
import { formatMoneyShort } from "@/lib/money";
import type { HostelCard } from "@/lib/hostels";
import { ui } from "@/lib/ui";

export function HostelCardView({ hostel }: { hostel: HostelCard }) {
  const price = hostel.starting_price_minor ? Number(hostel.starting_price_minor) : null;
  const available = Number(hostel.available_rooms);

  return (
    <article className="stage h-full">
      <div
        data-tilt
        data-tilt-strength="6"
        className={`${ui.cardTilt} flex h-full flex-col border border-line bg-surface hover:border-flame-600`}
      >
      <Link href={`/hostels/${hostel.slug}`} className="block">
        <div className="aspect-[16/10] w-full overflow-hidden bg-paper">
          {hostel.photo_id ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/hostels/photo/${hostel.photo_id}?v=2`}
              alt={`${hostel.name} in ${hostel.area}`}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-ink-400">Photograph not provided</div>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/hostels/${hostel.slug}`} className="text-sm font-semibold text-ink-950 hover:text-flame-800">
            {hostel.name}
          </Link>
          <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-semibold ${hostel.is_demo ? "bg-amber-bg text-amber-ink" : "bg-flame-50 text-flame-800"}`}>
            {hostel.is_demo ? "DEMO" : "Verified"}
          </span>
        </div>
        <p className="mt-1 text-xs text-ink-600">
          {hostel.area}, {hostel.city}
          {hostel.campus_name && hostel.distance_from_campus_km
            ? ` · ${hostel.distance_from_campus_km} km from ${hostel.campus_name}`
            : ""}
        </p>
        {hostel.is_demo && (
          <p className="mt-2 border border-amber-bg bg-amber-bg px-2 py-1 text-[11px] leading-relaxed text-amber-ink">
            Presentation demo — illustrative details and photos; no real room or payment.
          </p>
        )}
        {hostel.rating && (
          <p className="mt-1 text-xs text-ink-600">
            <span className="font-medium text-ink-900">{hostel.rating} / 5</span> · {hostel.review_count} verified
            review{Number(hostel.review_count) === 1 ? "" : "s"}
          </p>
        )}
        <div className="mt-2.5">
          {price !== null ? (
            <p className="text-sm text-ink-900">
              <span className="font-semibold">{formatMoneyShort(price)}</span>{" "}
              <span className="text-xs text-ink-500">from, per room</span>
            </p>
          ) : (
            <p className="text-xs text-ink-500">No rooms currently available</p>
          )}
          <p className="mt-0.5 text-xs text-ink-500">
            {available > 0 ? `${available} room${available === 1 ? "" : "s"} available` : "Fully booked"} ·{" "}
            {hostel.category_count} room categor{hostel.category_count === "1" ? "y" : "ies"}
          </p>
        </div>
        {hostel.facilities.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1">
            {hostel.facilities.slice(0, 4).map((facility) => (
              <li key={facility} className="rounded-sm border border-line px-1.5 py-0.5 text-[11px] text-ink-600">
                {facility}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto pt-3">
          <Link href={`/hostels/${hostel.slug}`} className={`${ui.btn} sheen w-full`}>
            View rooms
          </Link>
        </div>
      </div>
      </div>
    </article>
  );
}
