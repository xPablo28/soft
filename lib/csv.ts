/**
 * CSV export for research data.
 *
 * The first columns use the field names from the research brief so the files
 * can be analysed directly. Subsequent columns give the question text and the
 * human-readable answer.
 */

import {
  displayAnswer,
  fieldsFor,
  labelForOption,
  locationLabel,
  type SurveyType,
} from "./study";
import { answersFromRow, type ManagerResponse, type ResearchRow, type StudentResponse } from "./responses";
import { allFields } from "./validation";

type Column = { header: string; value: (row: ResearchRow) => string };

/** Prevent spreadsheet formula injection in exported text cells. */
function sanitiseCell(input: string): string {
  let value = input;
  // Strip control characters except newlines and tabs.
  value = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ");
  if (/^[=+\-@\t\r]/.test(value)) {
    value = `'${value}`;
  }
  return value;
}

function escapeCell(value: string): string {
  const clean = sanitiseCell(value);
  if (/[",\n\r]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function answerText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(String).join("; ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function isoDate(value: Date | string): string {
  return new Date(value).toISOString();
}

const studentColumns: Column[] = [
  { header: "respondent_reference", value: (r) => (r.record as StudentResponse).respondent_reference },
  { header: "location", value: (r) => locationLabel(r.record.location) },
  { header: "created_at", value: (r) => isoDate(r.record.created_at) },
  ...(
    [
      ["educational_status", "educationalStatus"],
      ["universities_applied_to", "universities"],
      ["programme", "text"],
      ["accommodation_secured", "single"],
      ["accommodation_search_method", "single"],
      ["accommodation_challenges", "text"],
      ["prior_accommodation_difficulty", "single"],
      ["travelled_without_accommodation", "single"],
      ["hostel_selection_priorities", "json"],
      ["platform_interest", "single"],
      ["pre_admission_reservation_interest", "single"],
      ["expected_hostel_information", "array"],
      ["confidence_in_verified_information", "single"],
      ["platform_communication_preference", "single"],
      ["preferred_package", "single"],
      ["price_affordability", "single"],
      ["willingness_to_pay", "single"],
      ["maximum_monthly_reservation_price", "money"],
      ["trust_requirements", "text"],
      ["distrust_concerns", "text"],
      ["receipt_expectation", "single"],
      ["reminder_preference", "single"],
      ["extension_interest", "single"],
      ["additional_features", "text"],
    ] as const
  ).map(([name, kind]) => ({
    header: name,
    value: (row: ResearchRow) => {
      const student = row.record as StudentResponse;
      const field = fieldsFor("student").find((f) => f.name === name);
      const raw = (student as unknown as Record<string, unknown>)[name];
      if (kind === "json" || kind === "array") return answerText(raw);
      if (kind === "money") return raw === null || raw === undefined ? "" : String(raw);
      if (kind === "text") return raw === null || raw === undefined ? "" : String(raw);
      if (!field) return answerText(raw);
      return raw === null || raw === undefined ? "" : displayAnswer(field, raw);
    },
  })),
  { header: "integrity_status", value: (r) => r.integrity.status },
  { header: "integrity_notes", value: (r) => r.integrity.issues.join("; ") },
];

const managerColumns: Column[] = [
  { header: "respondent_reference", value: (r) => (r.record as ManagerResponse).respondent_reference },
  { header: "location", value: (r) => locationLabel(r.record.location) },
  { header: "created_at", value: (r) => isoDate(r.record.created_at) },
  ...(
    [
      ["hostel_name", "text"],
      ["hostel_location", "text"],
      ["student_population_served", "text"],
      ["number_of_rooms", "number"],
      ["room_categories", "text"],
      ["accommodation_prices", "text"],
      ["rooms_available", "number"],
      ["student_discovery_methods", "text"],
      ["enquiry_period", "text"],
      ["pre_admission_enquiries", "single"],
      ["operational_challenges", "text"],
      ["failed_enquiries", "text"],
      ["platform_interest", "single"],
      ["pre_admission_reservation_willingness", "single"],
      ["maximum_commitment_period", "single"],
      ["willingness_to_accept_140", "single"],
      ["compensation_adequacy", "single"],
      ["reservation_slots", "number"],
      ["allocation_preference", "single"],
      ["commitment_conditions", "text"],
      ["dashboard_interest", "single"],
      ["notification_preference", "single"],
      ["reservation_honouring_agreement", "single"],
      ["accommodation_commission_willingness", "single"],
      ["additional_concerns", "text"],
    ] as const
  ).map(([name, kind]) => ({
    header: name,
    value: (row: ResearchRow) => {
      const manager = row.record as ManagerResponse;
      const raw = (manager as unknown as Record<string, unknown>)[name];
      if (kind !== "single") return raw === null || raw === undefined ? "" : String(raw);
      const field = fieldsFor("manager").find((f) => f.name === name);
      if (!field || field.kind !== "single") return answerText(raw);
      return raw === null || raw === undefined ? "" : labelForOption(field.options, String(raw));
    },
  })),
  { header: "integrity_status", value: (r) => r.integrity.status },
  { header: "integrity_notes", value: (r) => r.integrity.issues.join("; ") },
];

/** Question text plus readable answer columns, machine-readable field names. */
function questionColumns(type: SurveyType): Column[] {
  const columns: Column[] = [];
  for (const field of allFields(type)) {
    columns.push({
      header: `${field.name}__question`,
      value: () => field.label,
    });
    columns.push({
      header: `${field.name}__answer`,
      value: (row) => {
        const value = (row.record as unknown as Record<string, unknown>)[field.name];
        return value === null || value === undefined ? "" : displayAnswer(field, value);
      },
    });
  }
  return columns;
}

export function buildCsv(type: SurveyType, rows: ResearchRow[]): string {
  const base = type === "student" ? studentColumns : managerColumns;
  const columns = [...base, ...questionColumns(type)];
  const header = columns.map((c) => escapeCell(c.header)).join(",");
  const lines = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(","));
  return `${header}\n${lines.join("\n")}\n`;
}

/** Combined dataset: every respondent in one file with type-specific columns. */
export function buildCombinedCsv(students: ResearchRow[], managers: ResearchRow[]): string {
  const baseColumns = [
    "response_id",
    "survey_type",
    "respondent_reference",
    "research_location",
    "submitted_at_utc",
    "integrity_status",
    "integrity_notes",
  ];
  const questionNames = [
    ...new Set([
      ...fieldsFor("student").map((f) => `student.${f.name}`),
      ...fieldsFor("manager").map((f) => `manager.${f.name}`),
    ]),
  ];

  const header = [...baseColumns, ...questionNames].map(escapeCell).join(",");
  const toRow = (type: SurveyType) => (row: ResearchRow) => {
    const record = row.record;
    const answers = answersFromRow(type, record);
    const base = [
      record.id,
      type === "student" ? "student" : "hostel_manager",
      record.respondent_reference,
      locationLabel(record.location),
      isoDate(record.created_at),
      row.integrity.status,
      row.integrity.issues.join("; "),
    ];
    const cells = questionNames.map((name) => {
      const [rowType, fieldName] = name.split(".");
      if (rowType !== type) return "";
      const field = fieldsFor(type).find((f) => f.name === fieldName);
      const value = answers[fieldName];
      if (value === null || value === undefined) return "";
      return field ? displayAnswer(field, value) : answerText(value);
    });
    return [...base, ...cells].map((value) => escapeCell(String(value))).join(",");
  };

  const lines = [...students.map(toRow("student")), ...managers.map(toRow("manager"))];
  return `${header}\n${lines.join("\n")}\n`;
}
