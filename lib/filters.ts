/** Shared filter parsing for the administrator dashboard and CSV exports. */

import type { SurveyType } from "./study";

export type IntegrityFilter = "" | "valid" | "review" | "invalid";

export type ResearchFilters = {
  location: string;
  educationalStatus: string;
  package: string;
  willingnessToPay: string;
  managerInterest: string;
  search: string;
  integrity: IntegrityFilter;
};

export const EMPTY_FILTERS: ResearchFilters = {
  location: "",
  educationalStatus: "",
  package: "",
  willingnessToPay: "",
  managerInterest: "",
  search: "",
  integrity: "",
};

const ALLOWED = {
  location: ["", "atu", "ug_city"],
  educationalStatus: ["", "awaiting_admission", "admitted_not_enrolled", "currently_enrolled", "planning_to_apply", "other"],
  package: ["", "1_week", "2_weeks", "1_month", "none"],
  willingnessToPay: ["", "definitely", "probably", "unsure", "probably_not", "definitely_not"],
  managerInterest: ["", "yes", "no", "unsure"],
  integrity: ["", "valid", "review", "invalid"],
} as const;

type SearchParamsLike = { get(name: string): string | null };

function pick(params: SearchParamsLike, key: keyof typeof ALLOWED): string {
  const value = params.get(key) ?? "";
  return (ALLOWED[key] as readonly string[]).includes(value) ? value : "";
}

export function parseFilters(params: SearchParamsLike): ResearchFilters {
  return {
    location: pick(params, "location"),
    educationalStatus: pick(params, "educationalStatus"),
    package: pick(params, "package"),
    willingnessToPay: pick(params, "willingnessToPay"),
    managerInterest: pick(params, "managerInterest"),
    search: (params.get("q") ?? "").trim().slice(0, 120),
    integrity: pick(params, "integrity") as IntegrityFilter,
  };
}

export function filtersToQuery(filters: ResearchFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key === "search" ? "q" : key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function activeFilterCount(filters: ResearchFilters): number {
  return Object.values(filters).filter(Boolean).length;
}

export function integrityFilterFor(_type: SurveyType, integrity: IntegrityFilter): IntegrityFilter {
  return integrity;
}
