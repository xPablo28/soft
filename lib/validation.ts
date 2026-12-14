/**
 * Server and client side validation for survey submissions.
 *
 * The client uses `validateSubmission` to show inline errors before submitting,
 * and the API route uses the same function as the authoritative check before
 * anything is written to the database. Nothing that fails here is stored.
 */

import {
  fieldsFor,
  LOCATIONS,
  sectionsFor,
  type FieldDef,
  type LocationKey,
  type SurveyType,
} from "./study";

export type SurveyAnswers = Record<string, unknown>;

export type ParsedSubmission = {
  type: SurveyType;
  location: LocationKey;
  consent: boolean;
  answers: SurveyAnswers;
};

export type ValidationResult =
  | { ok: true; value: ParsedSubmission }
  | { ok: false; errors: Record<string, string>; general?: string };

type TextField = Extract<FieldDef, { kind: "text" | "textarea" }>;
type NumberField = Extract<FieldDef, { kind: "number" }>;

/** Fields that exist only as the optional free text behind an "Other" option. */
function otherFields(type: SurveyType): TextField[] {
  const result: TextField[] = [];
  for (const field of fieldsFor(type)) {
    if ((field.kind === "single" || field.kind === "multi") && "otherField" in field && field.otherField) {
      result.push({
        kind: "text",
        name: field.otherField,
        label: "Other details",
        maxLength: 240,
        required: false,
      });
    }
  }
  return result;
}

export function allFields(type: SurveyType): FieldDef[] {
  return [...fieldsFor(type), ...otherFields(type)];
}

export function fieldByName(type: SurveyType, name: string): FieldDef | undefined {
  return allFields(type).find((f) => f.name === name);
}

const OTHER_MAX = 240;

function cleanString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim();
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const normalised = value.replace(/[,\s]/g, "").replace(/^GH\u20b5/i, "");
    const n = Number(normalised);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isSurveyType(value: unknown): value is SurveyType {
  return value === "student" || value === "manager";
}

function isLocation(value: unknown): value is LocationKey {
  return LOCATIONS.some((l) => l.value === value);
}

/**
 * Validates a raw payload. `answers` values may arrive as strings from form
 * inputs; they are normalised to the storage representation.
 */
export function validateSubmission(raw: unknown): ValidationResult {
  const errors: Record<string, string> = {};
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors, general: "The submission could not be read." };
  }
  const body = raw as Record<string, unknown>;
  const type = body.type;
  if (!isSurveyType(type)) {
    return { ok: false, errors, general: "Select the survey you are completing." };
  }
  const location = body.location;
  if (!isLocation(location)) {
    errors.location = "Select the research location.";
  }
  if (body.consent !== true) {
    errors.consent = "Consent is required to take part in this research.";
  }
  const rawAnswers = body.answers;
  if (!rawAnswers || typeof rawAnswers !== "object" || Array.isArray(rawAnswers)) {
    return { ok: false, errors, general: "The answers could not be read." };
  }
  const answers = rawAnswers as Record<string, unknown>;
  const normalised: SurveyAnswers = {};

  for (const field of allFields(type)) {
    const value = answers[field.name];
    const isRequired = "required" in field ? field.required === true : false;

    if (field.kind === "single") {
      const v = cleanString(value);
      if (!v) {
        if (isRequired) errors[field.name] = "Please answer this question.";
        continue;
      }
      if (!field.options.some((o) => o.value === v)) {
        errors[field.name] = "Choose one of the listed answers.";
        continue;
      }
      normalised[field.name] = v;
      const trigger = "requiredOtherFor" in field ? field.requiredOtherFor : undefined;
      if (trigger && v === trigger && field.kind === "single" && field.otherField) {
        const other = cleanString(answers[field.otherField]);
        if (!other) {
          errors[field.otherField] = "Please specify the other option.";
        } else {
          normalised[field.otherField] = other.slice(0, OTHER_MAX);
        }
      }
      continue;
    }

    if (field.kind === "multi") {
      const list = Array.isArray(value) ? value : [];
      const values = [...new Set(list.map((v) => cleanString(v)).filter(Boolean))];
      if (values.length === 0) {
        if (isRequired) errors[field.name] = "Select at least one option.";
        continue;
      }
      const invalid = values.filter((v) => !field.options.some((o) => o.value === v));
      if (invalid.length > 0) {
        errors[field.name] = "One of the selected options is not valid.";
        continue;
      }
      normalised[field.name] = values;
      if (values.includes("other") && field.otherField) {
        const other = cleanString(answers[field.otherField]);
        if (other) normalised[field.otherField] = other.slice(0, OTHER_MAX);
      }
      continue;
    }

    if (field.kind === "matrix") {
      const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
      const rowValues: Record<string, string> = {};
      let missing = false;
      for (const row of field.rows) {
        const v = cleanString(source[row.key]);
        if (!v) {
          missing = true;
          continue;
        }
        if (!field.scale.some((s) => s.value === v)) {
          errors[field.name] = "One of the ratings is not valid.";
          break;
        }
        rowValues[row.key] = v;
      }
      if (errors[field.name]) continue;
      if (missing) {
        errors[field.name] = "Rate every factor before continuing.";
        continue;
      }
      normalised[field.name] = rowValues;
      continue;
    }

    if (field.kind === "number") {
      const n = cleanNumber(value);
      if (value === undefined || value === null || value === "") {
        if (isRequired) errors[field.name] = "Please enter a number.";
        continue;
      }
      if (n === null) {
        errors[field.name] = "Enter a valid number.";
        continue;
      }
      if (field.integer && !Number.isInteger(n)) {
        errors[field.name] = "Enter a whole number.";
        continue;
      }
      if (field.min !== undefined && n < field.min) {
        errors[field.name] = `Enter a number of ${field.min} or more.`;
        continue;
      }
      if (field.max !== undefined && n > field.max) {
        errors[field.name] = `Enter a number of ${field.max} or less.`;
        continue;
      }
      normalised[field.name] = n;
      continue;
    }

    // text / textarea
    const v = cleanString(value);
    if (!v) {
      if (isRequired) errors[field.name] = "Please answer this question.";
      continue;
    }
    const max = field.kind === "text" || field.kind === "textarea" ? (field.maxLength ?? 2000) : 2000;
    if (v.length > max) {
      errors[field.name] = `Please keep this answer under ${max} characters.`;
      continue;
    }
    normalised[field.name] = v;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { type, location: location as LocationKey, consent: true, answers: normalised },
  };
}

/** Amount of the questionnaire that has been completed, 0\u2013100. */
export function completionPercent(type: SurveyType, answers: SurveyAnswers): number {
  let total = 0;
  let done = 0;
  for (const field of fieldsFor(type)) {
    const required = "required" in field ? field.required === true : false;
    if (!required) continue;
    if (field.kind === "matrix") {
      const source = (answers[field.name] ?? {}) as Record<string, unknown>;
      total += field.rows.length;
      done += field.rows.filter((r) => cleanString(source[r.key]) !== "").length;
      continue;
    }
    total += 1;
    const value = answers[field.name];
    if (field.kind === "multi") {
      if (Array.isArray(value) && value.length > 0) done += 1;
    } else if (field.kind === "number") {
      if (cleanNumber(value) !== null) done += 1;
    } else if (cleanString(value) !== "") {
      done += 1;
    }
  }
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

/** Section-level progress, used by the section navigation in the forms. */
export function sectionAnsweredCount(type: SurveyType, sectionId: string, answers: SurveyAnswers) {
  const section = sectionsFor(type).find((s) => s.id === sectionId);
  if (!section) return { done: 0, total: 0 };
  let done = 0;
  let total = 0;
  for (const field of section.fields) {
    const required = "required" in field ? field.required === true : false;
    if (field.kind === "matrix") {
      const source = (answers[field.name] ?? {}) as Record<string, unknown>;
      total += field.rows.length;
      done += field.rows.filter((r) => cleanString(source[r.key]) !== "").length;
      continue;
    }
    if (!required) continue;
    total += 1;
    const value = answers[field.name];
    if (field.kind === "multi") {
      if (Array.isArray(value) && value.length > 0) done += 1;
    } else if (field.kind === "number") {
      if (cleanNumber(value) !== null) done += 1;
    } else if (cleanString(value) !== "") {
      done += 1;
    }
  }
  return { done, total };
}

/* ------------------------------------------------------------------------- */
/* Integrity review of stored responses                                      */
/* ------------------------------------------------------------------------- */

export type IntegrityStatus = "valid" | "review" | "invalid";

export type IntegrityResult = {
  status: IntegrityStatus;
  issues: string[];
  completion: number;
};

/**
 * Re-runs validation against a stored record and applies a small number of
 * consistency checks. Used by the administrator dashboard to identify
 * incomplete or invalid records. It never changes stored data.
 */
export function evaluateStoredResponse(type: SurveyType, answers: SurveyAnswers): IntegrityResult {
  const check = validateSubmission({ type, location: "atu", consent: true, answers });
  const issues: string[] = [];
  let status: IntegrityStatus = "valid";

  if (!check.ok) {
    status = "invalid";
    const count = Object.keys(check.errors).length;
    issues.push(`${count} answer${count === 1 ? "" : "s"} failed the questionnaire rules`);
  } else {
    const a = check.value.answers;
    if (type === "student") {
      const packageValue = a.preferred_package;
      const willingness = a.willingness_to_pay;
      if (
        packageValue === "none" &&
        (willingness === "definitely" || willingness === "probably")
      ) {
        issues.push("Selected no package but stated willingness to pay");
      }
    } else {
      const accept = a.willingness_to_accept_140;
      const adequate = a.compensation_adequacy;
      if (accept === "yes" && adequate === "no") {
        issues.push("Willing to accept GH\u20b5140 while stating it is not sufficient");
      }
      if (typeof a.reservation_slots === "number" && typeof a.number_of_rooms === "number" && a.reservation_slots > a.number_of_rooms) {
        issues.push("Reservation slots exceed the number of rooms reported");
      }
    }
    if (issues.length > 0) status = "review";
  }

  return { status, issues, completion: completionPercent(type, answers) };
}
