import Link from "next/link";
import { query } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { mapEmbedUrl } from "@/lib/hostel-detail";
import { ui } from "@/lib/ui";
import { CampusLocator } from "@/components/CampusLocator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Universities and campuses" };

export default async function UniversitiesPage() {
  const universities = await query<{
    id: string;
    name: string;
    short_name: string | null;
    city: string;
    region: string | null;
    description: string | null;
    latitude: string | null;
    longitude: string | null;
    campus_count: string;
    hostel_count: string;
  }>(
    `select u.id, u.name, u.short_name, u.city, u.region, u.description, u.latitude::text, u.longitude::text,
            (select count(*) from campuses c where c.university_id = u.id and c.is_active)::text as campus_count,
            (select count(*) from hostels h join campuses c on c.id = h.campus_id
              where c.university_id = u.id and h.status = 'approved')::text as hostel_count
       from universities u where u.is_active order by u.name`,
  );

  const campuses = await query<{
    id: string;
    university_id: string;
    name: string;
    address: string | null;
    description: string | null;
    latitude: string | null;
    longitude: string | null;
    hostel_count: string;
  }>(
    `select c.id, c.university_id, c.name, c.address, c.description, c.latitude::text, c.longitude::text,
            (select count(*) from hostels h where h.campus_id = c.id and h.status = 'approved')::text as hostel_count
       from campuses c join universities u on u.id = c.university_id
      where u.is_active and c.is_active order by c.name`,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="reveal" data-reveal="left">
        <PageHeader
          eyebrow="Directory"
          title="Universities and campuses"
          description="Campuses are directory entries used to show students hostels nearby. A listing here is not an institutional partnership."
        />
      </div>

      <div className="mt-6 space-y-6 university-directory-grid">
        {universities.map((university) => {
          const own = campuses.filter((campus) => campus.university_id === university.id);
          return (
            <section key={university.id} className={`${ui.card} reveal`} data-reveal>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2 className="text-lg font-semibold text-ink-950">{university.name}</h2>
                    {university.short_name && (
                      <span className="rounded-sm bg-paper px-1.5 py-0.5 text-xs font-medium text-ink-600">
                        {university.short_name}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {university.city}
                    {university.region ? `, ${university.region}` : ""} · {university.campus_count} campus
                    {Number(university.campus_count) === 1 ? "" : "es"} · {university.hostel_count} approved hostel
                    {Number(university.hostel_count) === 1 ? "" : "s"}
                  </p>
                  {university.description && <p className={`${ui.body} mt-2`}>{university.description}</p>}

                  <ul className="mt-3 divide-y divide-line border-t border-line">
                    {own.map((campus) => (
                      <li key={campus.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-ink-900">{campus.name}</p>
                          <p className="text-xs text-ink-500">
                            {campus.address ?? "Address not recorded"} · {campus.hostel_count} hostel
                            {Number(campus.hostel_count) === 1 ? "" : "s"} nearby
                          </p>
                          {campus.description && <p className="mt-0.5 text-xs text-ink-600">{campus.description}</p>}
                        </div>
                        <Link href={`/hostels?campus=${campus.id}`} className={ui.btnSmall}>
                          View hostels
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/hostels?university=${university.id}`} className={ui.btn}>
                      Hostels near {university.short_name ?? university.name}
                    </Link>
                    <Link href={`/reserve?university=${university.id}`} className={ui.btnSecondary}>
                      Reserving early
                    </Link>
                  </div>
                </div>

                {university.latitude && university.longitude && (
                  <div className="relative min-h-52">
                    {/* The locator is the floor: it stays visible wherever the
                        live map cannot load (blocked domain, offline, a browser
                        with third-party frames disabled). */}
                    <CampusLocator
                      name={university.name}
                      address={own[0]?.address ?? null}
                      latitude={university.latitude}
                      longitude={university.longitude}
                      hostelCount={Number(university.hostel_count)}
                      href={`/hostels?university=${university.id}`}
                    />
                    <iframe
                      title={`Map of ${university.name}`}
                      src={mapEmbedUrl(university.latitude, university.longitude, 14)}
                      className="absolute inset-0 h-full w-full border border-line"
                      loading="lazy"
                    />
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        Coordinates are approximate campus locations for distance reference. Distances shown on hostel pages are
        straight-line estimates, not travel distances.
      </p>
    </div>
  );
}
