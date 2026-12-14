"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { ResearchFilters } from "@/lib/filters";
import { EMPTY_FILTERS } from "@/lib/filters";
import { LOCATIONS } from "@/lib/study";

type Option = { value: string; label: string };

const educationalStatusOptions: Option[] = [
  { value: "awaiting_admission", label: "Awaiting admission" },
  { value: "admitted_not_enrolled", label: "Admitted, not enrolled" },
  { value: "currently_enrolled", label: "Currently enrolled" },
  { value: "planning_to_apply", label: "Planning to apply" },
  { value: "other", label: "Other" },
];

const packageOptions: Option[] = [
  { value: "1_week", label: "1 week — GH₵100" },
  { value: "2_weeks", label: "2 weeks — GH₵150" },
  { value: "1_month", label: "1 month — GH₵280" },
  { value: "none", label: "None" },
];

const willingnessOptions: Option[] = [
  { value: "definitely", label: "Definitely" },
  { value: "probably", label: "Probably" },
  { value: "unsure", label: "Unsure" },
  { value: "probably_not", label: "Probably not" },
  { value: "definitely_not", label: "Definitely not" },
];

const managerInterestOptions: Option[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Unsure" },
];

const integrityOptions: Option[] = [
  { value: "valid", label: "Valid" },
  { value: "review", label: "Needs review" },
  { value: "invalid", label: "Invalid / incomplete" },
];

const locationOptions: Option[] = LOCATIONS.map((l) => ({ value: l.value, label: l.short }));

function Select({
  label,
  name,
  value,
  options,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">{label}</span>
      <select
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-sm border border-line-strong bg-surface px-2 text-[13px] text-ink-900 focus:border-forest-600 focus:outline-none"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilterBar({
  type,
  initial,
  total,
  matched,
}: {
  type: "student" | "manager";
  initial: ResearchFilters;
  total: number;
  matched: number;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [filters, setFilters] = useState<ResearchFilters>(initial);
  const [search, setSearch] = useState(initial.search);
  const exportDataset = type === "student" ? "students" : "managers";

  const exportHref = useMemo(() => {
    const query = new URLSearchParams();
    query.set("dataset", exportDataset);
    const current = new URLSearchParams(params.toString());
    for (const [key, value] of current.entries()) {
      if (value) query.set(key, value);
    }
    return `/api/admin/export?${query.toString()}`;
  }, [exportDataset, params]);

  function apply(next: ResearchFilters) {
    setFilters(next);
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value) query.set(key === "search" ? "q" : key, value);
    }
    const qs = query.toString();
    router.push(qs ? `?${qs}` : "?", { scroll: false });
  }

  function update<K extends keyof ResearchFilters>(key: K, value: string) {
    apply({ ...filters, [key]: value } as ResearchFilters);
  }

  const active = Object.values(filters).filter(Boolean).length;

  return (
    <div className="border border-line bg-surface">
      <div className="flex flex-wrap items-end gap-2.5 p-3">
        <form
          className="flex min-w-[220px] flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update("search", search.trim());
          }}
        >
          <label className="flex-1">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Search</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reference, programme, hostel, answer text…"
              className="h-9 w-full rounded-sm border border-line-strong bg-surface px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-forest-600 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="mt-[18px] inline-flex h-9 items-center rounded-sm border border-line-strong bg-paper px-3 text-xs font-medium text-ink-800 hover:border-ink-400"
          >
            Search
          </button>
        </form>
        <div className="w-[150px]">
          <Select label="Location" name="location" value={filters.location} options={locationOptions} onChange={(v) => update("location", v)} />
        </div>
        {type === "student" ? (
          <>
            <div className="w-[160px]">
              <Select
                label="Educational status"
                name="educationalStatus"
                value={filters.educationalStatus}
                options={educationalStatusOptions}
                onChange={(v) => update("educationalStatus", v)}
              />
            </div>
            <div className="w-[150px]">
              <Select label="Package" name="package" value={filters.package} options={packageOptions} onChange={(v) => update("package", v)} />
            </div>
            <div className="w-[150px]">
              <Select
                label="Willingness to pay"
                name="willingnessToPay"
                value={filters.willingnessToPay}
                options={willingnessOptions}
                onChange={(v) => update("willingnessToPay", v)}
              />
            </div>
          </>
        ) : (
          <div className="w-[150px]">
            <Select
              label="Participation interest"
              name="managerInterest"
              value={filters.managerInterest}
              options={managerInterestOptions}
              onChange={(v) => update("managerInterest", v)}
            />
          </div>
        )}
        <div className="w-[160px]">
          <Select label="Data quality" name="integrity" value={filters.integrity} options={integrityOptions} onChange={(v) => update("integrity", v)} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
        <p className="text-xs text-ink-600">
          Showing <span className="tabular font-semibold text-ink-950">{matched}</span> of{" "}
          <span className="tabular">{total}</span> responses
          {active > 0 && <span className="text-ink-400"> · {active} filter{active === 1 ? "" : "s"} active</span>}
        </p>
        <div className="flex items-center gap-2">
          {active > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                apply(EMPTY_FILTERS);
              }}
              className="text-xs font-medium text-ink-600 underline underline-offset-2 hover:text-ink-950"
            >
              Clear filters
            </button>
          )}
          <a
            href={exportHref}
            className="inline-flex h-8 items-center rounded-sm border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-700 hover:border-ink-400"
          >
            Export current view (CSV)
          </a>
        </div>
      </div>
    </div>
  );
}
