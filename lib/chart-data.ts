/**
 * Builds the datasets used by the charts from real submissions only.
 * Every series is derived from stored responses; nothing is estimated or
 * filled in. Empty datasets render the "no responses" state.
 */

import type { ChartDatum } from "@/components/charts";
import {
  IMPORTANCE_SCALE,
  labelForOption,
  LOCATIONS,
  PRIORITY_FACTORS,
  type SurveyType,
} from "./study";
import type { ManagerResponse, ResearchRow, StudentResponse } from "./responses";

export function locationSeries(rows: ResearchRow[]): ChartDatum[] {
  return LOCATIONS.map((location) => ({
    label: location.short,
    value: rows.filter((r) => r.record.location === location.value).length,
  }));
}

function tallyBy(rows: ResearchRow[], fn: (row: ResearchRow) => string | null): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const key = fn(row);
    if (key === null) continue;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export function orderedSeries(
  counts: Record<string, number>,
  ordering: { value: string; label: string }[],
): ChartDatum[] {
  return ordering.map((item) => ({ label: item.label, value: counts[item.value] ?? 0 }));
}

export const EDUCATIONAL_STATUS_ORDER = [
  { value: "awaiting_admission", label: "Awaiting admission" },
  { value: "admitted_not_enrolled", label: "Admitted, not enrolled" },
  { value: "currently_enrolled", label: "Currently enrolled" },
  { value: "planning_to_apply", label: "Planning to apply" },
  { value: "other", label: "Other" },
];

export const INTEREST_ORDER = [
  { value: "definitely", label: "Definitely" },
  { value: "probably", label: "Probably" },
  { value: "unsure", label: "Unsure" },
  { value: "probably_not", label: "Probably not" },
  { value: "definitely_not", label: "Definitely not" },
];

export const PACKAGE_ORDER = [
  { value: "1_week", label: "1 week (GH₵100)" },
  { value: "2_weeks", label: "2 weeks (GH₵150)" },
  { value: "1_month", label: "1 month (GH₵280)" },
  { value: "none", label: "None" },
];

export const AFFORDABILITY_ORDER = [
  { value: "very_affordable", label: "Very affordable" },
  { value: "affordable", label: "Affordable" },
  { value: "neither", label: "Neither" },
  { value: "expensive", label: "Expensive" },
  { value: "very_expensive", label: "Very expensive" },
];

export const MANAGER_INTEREST_ORDER = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Unsure" },
];

export const MANAGER_ACCEPT_ORDER = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "depends_on_room", label: "Depends on room" },
];

export const COMMITMENT_ORDER = [
  { value: "1_week", label: "1 week" },
  { value: "2_weeks", label: "2 weeks" },
  { value: "1_month", label: "1 month" },
  { value: "only_after_admission", label: "Only after admission" },
];

export function educationalStatusSeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as StudentResponse).educational_status);
  return orderedSeries(counts, EDUCATIONAL_STATUS_ORDER);
}

export function platformInterestSeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as StudentResponse).platform_interest);
  return orderedSeries(counts, INTEREST_ORDER);
}

export function packageSeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as StudentResponse).preferred_package);
  return orderedSeries(counts, PACKAGE_ORDER);
}

export function affordabilitySeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as StudentResponse).price_affordability);
  return orderedSeries(counts, AFFORDABILITY_ORDER);
}

export function managerInterestSeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as ManagerResponse).platform_interest);
  return orderedSeries(counts, MANAGER_INTEREST_ORDER);
}

export function managerAccept140Series(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as ManagerResponse).willingness_to_accept_140);
  return orderedSeries(counts, MANAGER_ACCEPT_ORDER);
}

export function commitmentSeries(rows: ResearchRow[]): ChartDatum[] {
  const counts = tallyBy(rows, (r) => (r.record as ManagerResponse).maximum_commitment_period);
  return orderedSeries(counts, COMMITMENT_ORDER);
}

/** Rating distribution per hostel selection factor, for the stacked chart. */
export function priorityRows(rows: ResearchRow[]) {
  return PRIORITY_FACTORS.map((factor) => {
    const values = IMPORTANCE_SCALE.map((scale) => {
      return rows.filter((row) => {
        const ratings = (row.record as StudentResponse).hostel_selection_priorities ?? {};
        return ratings[factor.key] === scale.value;
      }).length;
    });
    return { label: factor.label, values };
  });
}

export function scaleLabels(): string[] {
  return IMPORTANCE_SCALE.map((s) => s.label);
}

/** All charts required by the research brief, keyed for the report page. */
export function buildReportData(students: ResearchRow[], managers: ResearchRow[]) {
  return {
    hasStudents: students.length > 0,
    hasManagers: managers.length > 0,
    studentsByLocation: locationSeries(students),
    educationalStatus: educationalStatusSeries(students),
    platformInterest: platformInterestSeries(students),
    packages: packageSeries(students),
    affordability: affordabilitySeries(students),
    managerInterest: managerInterestSeries(managers),
    managerAccept140: managerAccept140Series(managers),
    commitment: commitmentSeries(managers),
    priorities: priorityRows(students),
    scale: scaleLabels(),
  };
}

export function typeLabel(type: SurveyType): string {
  return type === "student" ? "Student" : "Hostel manager";
}

export function optionLabel(options: { value: string; label: string }[], value: string | null): string {
  return labelForOption(options, value);
}
