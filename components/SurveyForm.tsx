"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  displayAnswer,
  LOCATIONS,
  MANAGER_SECTIONS,
  PACKAGES,
  STUDENT_SECTIONS,
  SURVEY_META,
  type FieldDef,
  type SurveyType,
} from "@/lib/study";
import {
  completionPercent,
  sectionAnsweredCount,
  validateSubmission,
  type SurveyAnswers,
} from "@/lib/validation";
import { FieldInput } from "./fields";
import { SectionProgress } from "./SectionProgress";

type Stage = "consent" | "location" | "questions" | "review" | "submitting";

const DRAFT_PREFIX = "hostel-research-draft:";
const TOKEN_PREFIX = "hostel-research-token:";

type Draft = {
  location: string;
  answers: SurveyAnswers;
  stage: Stage;
};

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode; the survey still works.
  }
}

function getOrCreateToken(type: SurveyType): string {
  const key = `${TOKEN_PREFIX}${type}`;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const token = crypto.randomUUID();
    window.localStorage.setItem(key, token);
    return token;
  } catch {
    return "";
  }
}

export function SurveyForm({ type }: { type: SurveyType }) {
  const meta = SURVEY_META[type];
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const [stage, setStage] = useState<Stage>("consent");
  const [consent, setConsent] = useState(false);
  const [location, setLocation] = useState("");
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [sectionIndex, setSectionIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const sections = useMemo(() => (type === "student" ? STUDENT_SECTIONS : MANAGER_SECTIONS), [type]);

  // Restore a saved draft for this browser tab session.
  useEffect(() => {
    const draft = readJson<Draft>(`${DRAFT_PREFIX}${type}`);
    if (draft && draft.stage !== "submitting") {
      setAnswers(draft.answers ?? {});
      setLocation(draft.location ?? "");
      setStage(draft.stage && draft.stage !== "consent" ? draft.stage : "consent");
      setDraftRestored(Object.keys(draft.answers ?? {}).length > 0);
    }
    setHydrated(true);
  }, [type]);

  // Persist progress so an accidental reload does not lose answers. An empty
  // form is not stored, so a completed questionnaire starts clean next time.
  useEffect(() => {
    if (!hydrated) return;
    const hasAnswers = Object.values(answers).some((value) =>
      Array.isArray(value) ? value.length > 0 : value && typeof value === "object" ? Object.keys(value).length > 0 : value !== "" && value != null,
    );
    if (stage === "consent" && !location && !hasAnswers) {
      try {
        window.localStorage.removeItem(`${DRAFT_PREFIX}${type}`);
      } catch {
        // Ignore storage errors.
      }
      return;
    }
    writeJson(`${DRAFT_PREFIX}${type}`, { location, answers, stage } satisfies Draft);
  }, [answers, location, stage, hydrated, type]);

  const percent = useMemo(() => completionPercent(type, answers), [type, answers]);
  const currentSection = sections[sectionIndex];

  const setAnswer = useCallback((name: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  function goToSection(index: number) {
    setSectionIndex(index);
    window.scrollTo({ top: 0 });
  }

  function validateSection(index: number): boolean {
    const section = sections[index];
    const payload = { type, location: location || "atu", consent: true, answers };
    const result = validateSubmission(payload);
    if (result.ok) return true;
    const names = new Set(section.fields.map((f) => f.name));
    const relevant: Record<string, string> = {};
    for (const [key, message] of Object.entries(result.errors)) {
      if (names.has(key) || key.endsWith("_other")) relevant[key] = message;
    }
    if (Object.keys(relevant).length === 0) return true;
    setErrors((prev) => ({ ...prev, ...relevant }));
    setFormError("Some questions in this section still need an answer.");
    return false;
  }

  function nextSection() {
    setFormError(null);
    if (!validateSection(sectionIndex)) return;
    if (sectionIndex < sections.length - 1) {
      goToSection(sectionIndex + 1);
    } else {
      goToReview();
    }
  }

  function goToReview() {
    setFormError(null);
    for (let i = 0; i < sections.length; i += 1) {
      const payload = { type, location: location || "atu", consent: true, answers };
      const result = validateSubmission(payload);
      if (!result.ok) {
        const names = new Set(sections[i].fields.map((f) => f.name));
        const relevant = Object.entries(result.errors).filter(
          ([key]) => names.has(key) || key.endsWith("_other"),
        );
        if (relevant.length > 0) {
          setErrors(Object.fromEntries(relevant));
          setFormError(`Section ${String.fromCharCode(65 + i)} still has unanswered questions.`);
          goToSection(i);
          return;
        }
      }
    }
    setStage("review");
    window.scrollTo({ top: 0 });
  }

  async function submit() {
    setFormError(null);
    const token = getOrCreateToken(type);
    const payload = { type, location, consent, answers, clientToken: token };
    const check = validateSubmission(payload);
    if (!check.ok) {
      setErrors(check.errors);
      setFormError(check.general ?? "Please review the highlighted answers before submitting.");
      setStage("questions");
      return;
    }
    setStage("submitting");
    try {
      const response = await fetch("/api/survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      let body: { ok?: boolean; reference?: string; error?: string; errors?: Record<string, string> } = {};
      try {
        body = await response.json();
      } catch {
        // Non-JSON response, handled below.
      }
      if (response.ok && body.ok && body.reference) {
        try {
          window.localStorage.removeItem(`${DRAFT_PREFIX}${type}`);
          window.localStorage.removeItem(`${TOKEN_PREFIX}${type}`);
        } catch {
          // Ignore storage errors after a successful submission.
        }
        router.push(`/survey/submitted?ref=${encodeURIComponent(body.reference)}&type=${type}`);
        return;
      }
      if (body.errors) setErrors(body.errors);
      setFormError(body.error ?? "The response could not be saved. Please try again.");
      setStage("review");
    } catch {
      setFormError("No connection to the server. Check your internet connection and submit again.");
      setStage("review");
    }
  }

  function withdraw() {
    try {
      window.localStorage.removeItem(`${DRAFT_PREFIX}${type}`);
      window.localStorage.removeItem(`${TOKEN_PREFIX}${type}`);
    } catch {
      // Ignore.
    }
    router.push("/");
  }

  if (!hydrated) {
    return <div className="h-40 border border-line bg-surface" aria-hidden="true" />;
  }

  return (
    <div>
      {/* Progress */}
      <div className="sticky top-0 z-10 -mx-5 border-b border-line bg-paper/95 px-5 py-3 backdrop-blur sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <div className="flex items-center justify-between text-xs text-ink-500">
          <span className="font-medium text-ink-700">
            {stage === "consent"
              ? "Before you begin"
              : stage === "location"
                ? "Research location"
                : stage === "review" || stage === "submitting"
                  ? "Review and submit"
                  : currentSection?.title ?? meta.title}
          </span>
          <span className="tabular">{percent}% complete</span>
        </div>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Survey completion"
        >
          <div className="h-full bg-forest-600" style={{ width: `${percent}%` }} />
        </div>
      </div>

      {draftRestored && stage === "consent" && (
        <div className="mt-4 border border-line bg-white px-4 py-3 text-sm text-ink-600">
          Your earlier answers on this device were restored. You can continue where you stopped or clear them below.
        </div>
      )}

      {stage === "consent" && (
        <section className="mt-6 border border-line bg-surface p-5 sm:p-6">
          <h1 className="text-xl font-semibold text-ink-950">Research information and consent</h1>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-600">
            <p>
              This study examines whether an online platform for discovering and reserving student hostels in Accra
              would be useful, and how students and hostel managers would use it. It is conducted at Accra Technical
              University and the University of Ghana City Campus.
            </p>
            <p>
              The {meta.title.toLowerCase()} takes about {meta.minutes} and has {meta.count} questions. Your answers
              are anonymous: you are not asked for your name, phone number or email address, and no identifying
              information is stored.
            </p>
            <p>
              Participation is voluntary. You may stop at any time before submitting without giving a reason. Once
              submitted, a response cannot be linked back to you and therefore cannot be withdrawn.
            </p>
            <p>
              The data is used only to evaluate the proposed service, is stored securely, and is accessible only to
              the research team, in line with the Ghana Data Protection Act, 2012 (Act 843).
            </p>
          </div>

          <label className="mt-5 flex items-start gap-3 border-t border-line pt-5 text-sm text-ink-800">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded-sm border-line-strong accent-forest-600"
            />
            <span>
              I have read the information above and I agree to take part in this research. I understand that my
              participation is voluntary and that my answers will be recorded anonymously.
            </span>
          </label>
          {errors.consent && <p className="mt-2 text-sm text-red-ink">{errors.consent}</p>}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={!consent}
              onClick={() => {
                setStage("location");
                window.scrollTo({ top: 0 });
              }}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-sm bg-forest-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-forest-800 disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-white"
            >
              Continue to location
            </button>
            <button
              type="button"
              onClick={withdraw}
              className="inline-flex h-12 items-center justify-center rounded-sm border border-line bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-line-strong"
            >
              Do not participate
            </button>
          </div>
        </section>
      )}

      {stage === "location" && (
        <section className="mt-6 border border-line bg-surface p-5 sm:p-6">
          <h1 className="text-xl font-semibold text-ink-950">Select your research location</h1>
          <p className="mt-2 text-sm text-ink-600">
            Choose where this interview is taking place. Your location is recorded with your answers so the results
            can be compared between the two campuses.
          </p>
          <div className="mt-4 grid gap-2">
            {LOCATIONS.map((l) => (
              <label
                key={l.value}
                className={`flex cursor-pointer items-center gap-3 border p-4 text-sm ${
                  location === l.value ? "border-forest-600 bg-forest-50" : "border-line bg-surface hover:border-line-strong"
                }`}
              >
                <input
                  type="radio"
                  name="research-location"
                  value={l.value}
                  checked={location === l.value}
                  onChange={() => {
                    setLocation(l.value);
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.location;
                      return next;
                    });
                  }}
                  className="h-5 w-5 accent-forest-600"
                />
                <span className="font-medium text-ink-900">{l.label}</span>
              </label>
            ))}
          </div>
          {errors.location && <p className="mt-2 text-sm text-red-ink">{errors.location}</p>}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setStage("consent")}
              className="inline-flex h-12 items-center justify-center rounded-sm border border-line bg-surface px-5 text-sm font-medium text-ink-700"
            >
              Back
            </button>
            <button
              type="button"
              disabled={!location}
              onClick={() => {
                setStage("questions");
                setSectionIndex(0);
                window.scrollTo({ top: 0 });
              }}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-sm bg-forest-700 px-5 text-sm font-semibold text-white hover:bg-forest-800 disabled:cursor-not-allowed disabled:bg-line-strong"
            >
              Begin {meta.shortTitle.toLowerCase()} survey
            </button>
          </div>
        </section>
      )}

      {stage === "questions" && currentSection && (
        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            nextSection();
          }}
        >
          <SectionProgress
            sections={sections}
            current={sectionIndex}
            type={type}
            answers={answers}
            onSelect={(index) => {
              setFormError(null);
              goToSection(index);
              setStage("questions");
            }}
          />

          <section className="mt-5 border border-line bg-surface p-5 sm:p-6">
            <h1 className="text-lg font-semibold text-ink-950">{currentSection.title}</h1>
            {currentSection.intro && <p className="mt-2 text-sm leading-relaxed text-ink-600">{currentSection.intro}</p>}

            {type === "student" && currentSection.id === "student_d" && (
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {PACKAGES.map((pkg) => (
                  <div key={pkg.value} className="border border-line bg-paper px-3 py-2.5">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{pkg.label}</p>
                    <p className="mt-0.5 text-base font-semibold text-ink-950">{pkg.price}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 space-y-6">
              {currentSection.fields.map((field, index) => (
                <FieldInput
                  key={field.name}
                  field={field}
                  index={index + 1}
                  value={answers[field.name]}
                  error={errors[field.name]}
                  onChange={(value) => setAnswer(field.name, value)}
                  others={setAnswer}
                  allAnswers={answers}
                />
              ))}
            </div>

            {formError && (
              <p role="alert" className="mt-5 border border-red-bg bg-red-bg px-3 py-2 text-sm text-red-ink">
                {formError}
              </p>
            )}
          </section>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => (sectionIndex === 0 ? setStage("location") : goToSection(sectionIndex - 1))}
              className="inline-flex h-12 items-center justify-center rounded-sm border border-line bg-surface px-5 text-sm font-medium text-ink-700"
            >
              Back
            </button>
            <button
              type="submit"
              className="inline-flex h-12 flex-1 items-center justify-center rounded-sm bg-forest-700 px-5 text-sm font-semibold text-white hover:bg-forest-800"
            >
              {sectionIndex === sections.length - 1 ? "Review answers" : "Continue"}
            </button>
          </div>
          <button
            type="button"
            onClick={withdraw}
            className="mt-3 w-full px-2 py-2 text-xs text-ink-500 underline underline-offset-2 hover:text-ink-800"
          >
            Withdraw from this survey
          </button>
        </form>
      )}

      {(stage === "review" || stage === "submitting") && (
        <section className="mt-6">
          <div className="border border-line bg-surface p-5 sm:p-6">
            <h1 className="text-lg font-semibold text-ink-950">Review your answers</h1>
            <p className="mt-2 text-sm text-ink-600">
              Check your answers below. Use &ldquo;Edit&rdquo; to change a section. Nothing is stored until you submit.
            </p>
            <dl className="mt-4 grid gap-x-6 gap-y-2 border-y border-line py-3 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Survey</dt>
                <dd className="text-right font-medium text-ink-900">{meta.title}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Research location</dt>
                <dd className="text-right font-medium text-ink-900">
                  {LOCATIONS.find((l) => l.value === location)?.label ?? "—"}
                </dd>
              </div>
            </dl>

            <div className="mt-4 space-y-4">
              {sections.map((section, index) => (
                <div key={section.id} className="border border-line">
                  <div className="flex items-center justify-between gap-3 bg-paper px-4 py-2.5">
                    <h2 className="text-sm font-semibold text-ink-900">{section.title}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setStage("questions");
                        goToSection(index);
                      }}
                      className="text-xs font-medium text-forest-700 underline underline-offset-2"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="divide-y divide-line">
                    {section.fields.map((field) => (
                      <div key={field.name} className="px-4 py-2.5 text-sm">
                        <dt className="text-ink-500">{field.label}</dt>
                        <dd className="mt-0.5 break-words font-medium text-ink-900">
                          {formatReviewAnswer(field, answers[field.name])}
                        </dd>
                        {otherAnswerFor(field, answers) && (
                          <dd className="text-xs text-ink-600">Other: {otherAnswerFor(field, answers)}</dd>
                        )}
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>

            {formError && (
              <p role="alert" className="mt-4 border border-red-bg bg-red-bg px-3 py-2 text-sm text-red-ink">
                {formError}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setStage("questions");
                  goToSection(sections.length - 1);
                }}
                className="inline-flex h-12 items-center justify-center rounded-sm border border-line bg-surface px-5 text-sm font-medium text-ink-700"
              >
                Back to answers
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={stage === "submitting"}
                className="inline-flex h-12 flex-1 items-center justify-center rounded-sm bg-forest-700 px-5 text-sm font-semibold text-white hover:bg-forest-800 disabled:cursor-wait disabled:opacity-70"
              >
                {stage === "submitting" ? "Submitting…" : "Submit my response"}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={withdraw}
            disabled={stage === "submitting"}
            className="mt-3 w-full px-2 py-2 text-xs text-ink-500 underline underline-offset-2 hover:text-ink-800 disabled:opacity-50"
          >
            Withdraw from this survey
          </button>
        </section>
      )}
    </div>
  );
}

function otherAnswerFor(field: FieldDef, answers: SurveyAnswers): string | null {
  if (!("otherField" in field) || !field.otherField) return null;
  const value = answers[field.otherField];
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function formatReviewAnswer(field: FieldDef, value: unknown): string {
  if (value === undefined || value === null || value === "") return "Not answered";
  if (field.kind === "multi" && Array.isArray(value) && value.length === 0) return "Not answered";
  if (field.kind === "number") {
    const n = Number(value);
    return field.suffix ? `${n.toLocaleString("en-GH")} ${field.suffix}` : n.toLocaleString("en-GH");
  }
  return displayAnswer(field, value);
}
