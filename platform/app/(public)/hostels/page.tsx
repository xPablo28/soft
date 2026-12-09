import Link from "next/link";
import { query } from "@/lib/db";
import { searchHostels } from "@/lib/hostels";
import { HostelCardView } from "@/components/HostelCardView";
import { HostelFilters } from "@/components/HostelFilters";
import { FACILITY_OPTIONS } from "@/lib/areas";
import { ui } from "@/lib/ui";

export const metadata = { title: "Find a hostel" };
export const dynamic = "force-dynamic";

type Search = {
  university?: string;
  campus?: string;
  area?: string;
  q?: string;
  min?: string;
  max?: string;
  occupancy?: string;
  facilities?: string;
  sort?: string;
  mode?: string;
};

function money(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export default async function HostelsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const reserveMode = sp.mode === "reserve";

  const [universities, campuses, areas, hostels] = await Promise.all([
    query<{ id: string; name: string; short_name: string | null }>(
      "select id, name, short_name from universities where is_active order by name",
    ),
    query<{ id: string; name: string; university_id: string }>(
      "select c.id, c.name, c.university_id from campuses c join universities u on u.id = c.university_id where u.is_active and c.is_active order by c.name",
    ),
    query<{ area: string }>(
      "select distinct h.area from hostels h where h.status = 'approved' order by h.area",
    ),
    searchHostels({
      universityId: sp.university,
      campusId: sp.campus,
      area: sp.area,
      q: sp.q,
      minPriceMinor: money(sp.min),
      maxPriceMinor: money(sp.max),
      occupancy: sp.occupancy ? Number(sp.occupancy) : null,
      facilities: sp.facilities?.split(",").filter(Boolean),
      sort: sp.sort === "price" || sp.sort === "newest" ? sp.sort : "distance",
      onlyAvailable: true,
      limit: 30,
    }),
  ]);

  const selectedUniversity = universities.find((item) => item.id === sp.university);
  const filterCount = [sp.university, sp.campus, sp.area, sp.q, sp.min, sp.max, sp.occupancy, sp.facilities].filter(
    Boolean,
  ).length;

  function link(overrides: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const base: Record<string, string | undefined> = { ...sp, ...overrides };
    for (const [key, value] of Object.entries(base)) {
      if (value && key !== "mode") params.set(key, value);
    }
    if (reserveMode) params.set("mode", "reserve");
    return `/hostels${params.size ? `?${params.toString()}` : ""}`;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="border-b border-line pb-6">
        <p className={ui.label}>{reserveMode ? "Advance reservation" : "Hostel directory"}</p>
        <h1 className={`${ui.h1} mt-1`}>
          {selectedUniversity ? `Hostels near ${selectedUniversity.name}` : "Verified student hostels"}
        </h1>
        <p className={`${ui.body} mt-2 max-w-2xl`}>
          {reserveMode
            ? "Choose a hostel and reserve a room before your admission decision. The manager confirms the allocation before the reservation is confirmed."
            : "Every listing is submitted by its manager and verified by our team. Prices and availability below come from the hostels themselves."}
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <HostelFilters
            universities={universities}
            campuses={campuses}
            areas={areas}
            facilities={[...FACILITY_OPTIONS]}
          />
        </aside>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-700">
              <span className="font-semibold text-ink-950">{hostels.length}</span>{" "}
              {hostels.length === 1 ? "hostel" : "hostels"}
              {filterCount > 0 ? " matching your filters" : " available"}
            </p>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-ink-500">Sort</span>
              {[
                { key: "distance", label: "Nearest" },
                { key: "price", label: "Lowest price" },
                { key: "newest", label: "Newest" },
              ].map((option) => (
                <Link
                  key={option.key}
                  href={link({ sort: option.key === "distance" ? undefined : option.key })}
                  className={`rounded-sm px-2 py-1 ${
                    (sp.sort ?? "distance") === option.key
                      ? "bg-ink-950 text-white"
                      : "border border-line-strong text-ink-700 hover:border-ink-400"
                  }`}
                >
                  {option.label}
                </Link>
              ))}
            </div>
          </div>

          {hostels.length === 0 ? (
            <div className="mt-4 border border-dashed border-line-strong bg-surface px-5 py-12 text-center">
              <p className="text-sm font-semibold text-ink-900">No hostels match these filters</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-600">
                Try removing a filter or widening the price range. New hostels appear as managers publish them and
                our team verifies the details.
              </p>
              <Link href="/hostels" className={`${ui.btnSecondary} mt-4`}>
                Clear all filters
              </Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {hostels.map((hostel) => (
                <HostelCardView key={hostel.id} hostel={hostel} reserveMode={reserveMode} />
              ))}
            </div>
          )}

          <div className="mt-8 border border-line bg-surface p-5">
            <h2 className={ui.h3}>How reservations work</h2>
            <p className={`${ui.body} mt-1.5`}>
              A reservation holds a room near your chosen university for 1 week (GH₵100), 2 weeks (GH₵150) or
              1 month (GH₵280). The hostel manager confirms that a room has been allocated before the reservation
              is shown as confirmed. If you gain admission elsewhere, open a support case and we will apply the
              published reservation terms.
            </p>
            <Link href="/legal/reservation-policy" className="mt-2 inline-block text-sm font-medium text-teal-700 hover:underline">
              Read the reservation policy
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
