"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ui } from "@/lib/ui";

type Option = { id: string; name: string; university_id?: string };

export function HostelFilters({
  universities,
  campuses,
  areas,
  facilities,
}: {
  universities: Option[];
  campuses: (Option & { university_id: string })[];
  areas: { area: string }[];
  facilities: string[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [university, setUniversity] = useState(params.get("university") ?? "");
  const [campus, setCampus] = useState(params.get("campus") ?? "");
  const [area, setArea] = useState(params.get("area") ?? "");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [minPrice, setMinPrice] = useState(params.get("min") ?? "");
  const [maxPrice, setMaxPrice] = useState(params.get("max") ?? "");
  const [occupancy, setOccupancy] = useState(params.get("occupancy") ?? "");
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>(
    params.get("facilities")?.split(",").filter(Boolean) ?? [],
  );

  const visibleCampuses = useMemo(
    () => campuses.filter((item) => !university || item.university_id === university),
    [campuses, university],
  );

  function apply(event?: React.FormEvent) {
    event?.preventDefault();
    const next = new URLSearchParams();
    if (university) next.set("university", university);
    if (campus) next.set("campus", campus);
    if (area) next.set("area", area);
    if (q) next.set("q", q);
    if (minPrice) next.set("min", String(Math.round(Number(minPrice) * 100)));
    if (maxPrice) next.set("max", String(Math.round(Number(maxPrice) * 100)));
    if (occupancy) next.set("occupancy", occupancy);
    if (selectedFacilities.length) next.set("facilities", selectedFacilities.join(","));
    const sort = params.get("sort");
    if (sort) next.set("sort", sort);
    if (params.get("mode")) next.set("mode", params.get("mode") as string);
    router.push(`/hostels${next.size ? `?${next.toString()}` : ""}`);
  }

  function reset() {
    setUniversity("");
    setCampus("");
    setArea("");
    setQ("");
    setMinPrice("");
    setMaxPrice("");
    setOccupancy("");
    setSelectedFacilities([]);
    router.push("/hostels");
  }

  return (
    <form onSubmit={apply} className="border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink-950">Filter hostels</h2>
        <button type="button" onClick={reset} className="text-xs text-ink-600 underline underline-offset-2 hover:text-ink-900">
          Reset
        </button>
      </div>

      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor="f-q" className="label">Hostel or area name</label>
          <input id="f-q" value={q} onChange={(event) => setQ(event.target.value)} className={ui.input} placeholder="e.g. Adabraka" />
        </div>

        <div>
          <label htmlFor="f-university" className="label">University</label>
          <select
            id="f-university"
            value={university}
            onChange={(event) => {
              setUniversity(event.target.value);
              setCampus("");
            }}
            className={ui.input}
          >
            <option value="">All universities</option>
            {universities.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-campus" className="label">Campus</label>
          <select id="f-campus" value={campus} onChange={(event) => setCampus(event.target.value)} className={ui.input}>
            <option value="">Any campus</option>
            {visibleCampuses.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-area" className="label">Area</label>
          <select id="f-area" value={area} onChange={(event) => setArea(event.target.value)} className={ui.input}>
            <option value="">Any area</option>
            {areas.map((item) => (
              <option key={item.area} value={item.area}>{item.area}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="f-min" className="label">Min GH₵</label>
            <input id="f-min" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} inputMode="decimal" className={ui.input} placeholder="0" />
          </div>
          <div>
            <label htmlFor="f-max" className="label">Max GH₵</label>
            <input id="f-max" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} inputMode="decimal" className={ui.input} placeholder="5,000" />
          </div>
        </div>

        <div>
          <label htmlFor="f-occupancy" className="label">Sleeps at least</label>
          <select id="f-occupancy" value={occupancy} onChange={(event) => setOccupancy(event.target.value)} className={ui.input}>
            <option value="">Any occupancy</option>
            {[1, 2, 3, 4].map((value) => (
              <option key={value} value={value}>{value} {value === 1 ? "person" : "people"}</option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="label">Facilities</legend>
          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            {facilities.map((facility) => (
              <label key={facility} className="flex items-start gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  checked={selectedFacilities.includes(facility)}
                  onChange={(event) =>
                    setSelectedFacilities((current) =>
                      event.target.checked ? [...current, facility] : current.filter((item) => item !== facility),
                    )
                  }
                  className="mt-0.5 accent-teal-700"
                />
                {facility}
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className={`${ui.btn} w-full`}>
          Apply filters
        </button>
      </div>
    </form>
  );
}
