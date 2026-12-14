/**
 * Server-side research data access.
 *
 * All survey responses are read here, never on the client. Integrity flags are
 * derived from the stored answers with the same validation rules used at
 * submission time, so a record cannot become "valid" just because it was
 * inserted directly into the database.
 */

import "server-only";
import { createHash } from "node:crypto";
import { sql } from "./db";
import type { ResearchFilters } from "./filters";
import { evaluateStoredResponse, type IntegrityResult, type IntegrityStatus } from "./validation";
import {
  fieldsFor,
  MANAGER_SECTIONS,
  STUDENT_SECTIONS,
  type SectionDef,
  type SurveyType,
} from "./study";

export type StudentResponse = {
  id: string;
  respondent_reference: string;
  location: string;
  institution: string;
  educational_status: string;
  universities_applied_to: string[];
  universities_applied_to_other: string | null;
  programme: string;
  accommodation_secured: string;
  accommodation_search_method: string;
  accommodation_search_method_other: string | null;
  accommodation_challenges: string;
  prior_accommodation_difficulty: string;
  travelled_without_accommodation: string;
  hostel_selection_priorities: Record<string, string>;
  platform_interest: string;
  pre_admission_reservation_interest: string;
  expected_hostel_information: string[];
  expected_hostel_information_other: string | null;
  confidence_in_verified_information: string;
  platform_communication_preference: string;
  preferred_package: string;
  price_affordability: string;
  willingness_to_pay: string;
  maximum_monthly_reservation_price: string;
  trust_requirements: string;
  distrust_concerns: string;
  receipt_expectation: string;
  reminder_preference: string;
  extension_interest: string;
  additional_features: string | null;
  created_at: Date;
};

export type ManagerResponse = {
  id: string;
  respondent_reference: string;
  location: string;
  hostel_name: string;
  hostel_location: string;
  student_population_served: string;
  number_of_rooms: number;
  room_categories: string;
  accommodation_prices: string;
  rooms_available: number;
  student_discovery_methods: string;
  enquiry_period: string;
  pre_admission_enquiries: string;
  operational_challenges: string;
  failed_enquiries: string;
  platform_interest: string;
  pre_admission_reservation_willingness: string;
  maximum_commitment_period: string;
  willingness_to_accept_140: string;
  compensation_adequacy: string;
  reservation_slots: number;
  allocation_preference: string;
  commitment_conditions: string;
  dashboard_interest: string;
  notification_preference: string;
  reservation_honouring_agreement: string;
  accommodation_commission_willingness: string;
  additional_concerns: string | null;
  created_at: Date;
};

export type StoredRow = StudentResponse | ManagerResponse;

export type ResearchRow<T extends StoredRow = StoredRow> = {
  record: T;
  integrity: IntegrityResult;
};

export type ResponseListItem = {
  id: string;
  reference: string;
  location: string;
  createdAt: string;
  integrity: IntegrityStatus;
  issues: string[];
  summary: string;
  secondary: string;
};

/* ------------------------------------------------------------------------- */
/* Internal helpers                                                          */
/* ------------------------------------------------------------------------- */

export function answersFromRow(type: SurveyType, row: StoredRow): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const field of fieldsFor(type)) {
    const value = (row as unknown as Record<string, unknown>)[field.name];
    answers[field.name] = value === undefined ? null : value;
  }
  return answers;
}

/** Rows with a derived integrity status, newest first. */
export async function getResearchRows(type: SurveyType): Promise<ResearchRow[]> {
  const table = type === "student" ? "student_responses" : "hostel_manager_responses";
  const rows =
    type === "student"
      ? await sql<StudentResponse>(`select * from ${table} order by created_at desc, id desc`)
      : await sql<ManagerResponse>(`select * from ${table} order by created_at desc, id desc`);
  return rows.map((record) => ({
    record,
    integrity: evaluateStoredResponse(type, answersFromRow(type, record)),
  }));
}

/* ------------------------------------------------------------------------- */
/* Filtering                                                                 */
/* ------------------------------------------------------------------------- */

function normaliseNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return Number.NaN;
}

export function matchesFilters(type: SurveyType, row: ResearchRow, filters: ResearchFilters): boolean {
  const record = row.record;
  if (filters.location && record.location !== filters.location) return false;
  if (filters.integrity && row.integrity.status !== filters.integrity) return false;

  if (type === "student") {
    const student = row.record as StudentResponse;
    if (filters.educationalStatus && student.educational_status !== filters.educationalStatus) return false;
    if (filters.package && student.preferred_package !== filters.package) return false;
    if (filters.willingnessToPay && student.willingness_to_pay !== filters.willingnessToPay) return false;
  } else {
    const manager = row.record as ManagerResponse;
    if (filters.managerInterest && manager.platform_interest !== filters.managerInterest) return false;
    // Educational status, package and willingness to pay are student research
    // dimensions; they do not apply to the hostel manager dataset.
    if (filters.educationalStatus || filters.package || filters.willingnessToPay) return false;
  }

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const haystack = JSON.stringify(record).toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

export function applyFilters(type: SurveyType, rows: ResearchRow[], filters: ResearchFilters): ResearchRow[] {
  return rows.filter((row) => matchesFilters(type, row, filters));
}

/* ------------------------------------------------------------------------- */
/* Metrics                                                                   */
/* ------------------------------------------------------------------------- */

export type StudentMetrics = {
  total: number;
  atu: number;
  cityCampus: number;
  awaitingAdmission: number;
  interested: number;
  willingToPay: number;
  mostPreferredPackage: { value: string; count: number } | null;
  packageCounts: Record<string, number>;
  affordabilityCounts: Record<string, number>;
  interestCounts: Record<string, number>;
  educationalStatusCounts: Record<string, number>;
};

export function buildStudentMetrics(rows: ResearchRow[]): StudentMetrics {
  const c = (fn: (s: StudentResponse) => boolean) => rows.filter((r) => fn(r.record as StudentResponse)).length;
  const tally = (fn: (s: StudentResponse) => string | null) => {
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const key = fn(row.record as StudentResponse);
      if (key === null) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  };

  const packageCounts = tally((s) => s.preferred_package);
  const preferred = Object.entries(packageCounts)
    .filter(([key]) => key !== "none")
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  return {
    total: rows.length,
    atu: c((s) => s.location === "atu"),
    cityCampus: c((s) => s.location === "ug_city"),
    awaitingAdmission: c((s) => s.educational_status === "awaiting_admission"),
    interested: c((s) => s.platform_interest === "definitely" || s.platform_interest === "probably"),
    willingToPay: c((s) => s.willingness_to_pay === "definitely" || s.willingness_to_pay === "probably"),
    mostPreferredPackage: preferred ? { value: preferred[0], count: preferred[1] } : null,
    packageCounts,
    affordabilityCounts: tally((s) => s.price_affordability),
    interestCounts: tally((s) => s.platform_interest),
    educationalStatusCounts: tally((s) => s.educational_status),
  };
}

export type ManagerMetrics = {
  total: number;
  interested: number;
  holdOneMonth: number;
  accept140: number;
  averageSlots: number | null;
  concerns: { reference: string; hostelName: string; text: string }[];
  commitmentCounts: Record<string, number>;
  acceptCounts: Record<string, number>;
  interestCounts: Record<string, number>;
};

export function buildManagerMetrics(rows: ResearchRow[]): ManagerMetrics {
  const managers = rows.map((r) => r.record as ManagerResponse);
  const tally = (fn: (m: ManagerResponse) => string | null) => {
    const counts: Record<string, number> = {};
    for (const m of managers) {
      const key = fn(m);
      if (key === null) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  };
  const slots = managers
    .map((m) => normaliseNumber(m.reservation_slots))
    .filter((n) => Number.isFinite(n));
  return {
    total: managers.length,
    interested: managers.filter((m) => m.platform_interest === "yes").length,
    holdOneMonth: managers.filter((m) => m.maximum_commitment_period === "1_month").length,
    accept140: managers.filter((m) => m.willingness_to_accept_140 === "yes").length,
    averageSlots: slots.length > 0 ? slots.reduce((a, b) => a + b, 0) / slots.length : null,
    concerns: managers
      .map((m) => ({
        reference: m.respondent_reference,
        hostelName: m.hostel_name,
        text: (m.additional_concerns ?? "").trim(),
      }))
      .filter((m) => m.text.length > 0),
    commitmentCounts: tally((m) => m.maximum_commitment_period),
    acceptCounts: tally((m) => m.willingness_to_accept_140),
    interestCounts: tally((m) => m.platform_interest),
  };
}

/* ------------------------------------------------------------------------- */
/* Row summaries for tables and lists                                        */
/* ------------------------------------------------------------------------- */

export function summariseRow(type: SurveyType, row: ResearchRow): ResponseListItem {
  const record = row.record;
  if (type === "student") {
    const s = record as StudentResponse;
    return {
      id: s.id,
      reference: s.respondent_reference,
      location: s.location,
      createdAt: new Date(s.created_at).toISOString(),
      integrity: row.integrity.status,
      issues: row.integrity.issues,
      summary: s.programme,
      secondary: s.educational_status,
    };
  }
  const m = record as ManagerResponse;
  return {
    id: m.id,
    reference: m.respondent_reference,
    location: m.location,
    createdAt: new Date(m.created_at).toISOString(),
    integrity: row.integrity.status,
    issues: row.integrity.issues,
    summary: m.hostel_name,
    secondary: m.hostel_location,
  };
}

export function sectionsWithAnswers(type: SurveyType): SectionDef[] {
  return type === "student" ? STUDENT_SECTIONS : MANAGER_SECTIONS;
}

/** SHA-256 of the canonical answer set, used for duplicate detection. */
export function answersHash(type: SurveyType, answers: Record<string, unknown>): string {
  const canonical: Record<string, unknown> = {};
  for (const key of Object.keys(answers).sort()) {
    const value = answers[key];
    if (value === null || value === undefined || value === "") continue;
    canonical[key] = value;
  }
  return createHash("sha256").update(`${type}|${JSON.stringify(canonical)}`).digest("hex");
}
