"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { ADMISSION_STATUS_LABELS } from "@/lib/ui";
import type { StudentProfile } from "@/lib/student";

type University = { id: string; name: string; short_name: string | null };

const STAGES = [
  "Senior high school graduate",
  "Awaiting WASSCE results",
  "National service completed",
  "Undergraduate student",
  "Postgraduate applicant",
  "Other",
];

export function AcademicProfileForm({
  profile,
  universities,
  selected,
}: {
  profile: StudentProfile | null;
  universities: University[];
  selected: { id: string; isPreferred: boolean }[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>(selected.map((item) => item.id));
  const [preferred, setPreferred] = useState(
    selected.find((item) => item.isPreferred)?.id ?? profile?.preferred_university_id ?? "",
  );
  const [stage, setStage] = useState(profile?.educational_stage ?? "");
  const [programme, setProgramme] = useState(profile?.programme_of_study ?? "");
  const [status, setStatus] = useState(profile?.admission_status ?? "planning_to_apply");
  const [year, setYear] = useState(profile?.expected_academic_year ?? "");
  const [arrival, setArrival] = useState(profile?.expected_arrival_date ?? "");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  function toggleUniversity(id: string) {
    setChosen((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      if (preferred && !next.includes(preferred)) setPreferred(next[0] ?? "");
      if (!preferred && next.length === 1) setPreferred(next[0]);
      return next;
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/student/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          educational_stage: stage,
          universities: chosen,
          preferred_university_id: preferred || null,
          programme_of_study: programme,
          admission_status: status,
          expected_academic_year: year,
          expected_arrival_date: arrival || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage({ tone: "error", text: payload.error ?? "Could not save your profile." });
        setPending(false);
        return;
      }
      setMessage({ tone: "success", text: "Your academic profile has been saved." });
      setPending(false);
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Could not reach the server. Try again." });
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={ui.card + " space-y-6"}>
      {message && (
        <div role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? ui.bannerError : ui.bannerSuccess}>
          {message.text}
        </div>
      )}

      <section>
        <h2 className={ui.h3}>Current stage</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {STAGES.map((option) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center gap-2 border px-3 py-2 text-sm ${
                stage === option ? "border-flame-600 bg-flame-50/50" : "border-line"
              }`}
            >
              <input type="radio" name="stage" checked={stage === option} onChange={() => setStage(option)} className="accent-flame-700" />
              {option}
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className={ui.h3}>Universities you have applied to, or plan to apply to</h2>
        <p className={ui.body + " mt-1"}>Select every university you are considering. Mark one as your preferred choice.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {universities.map((university) => {
            const isChosen = chosen.includes(university.id);
            return (
              <div
                key={university.id}
                className={`flex items-start justify-between gap-2 border p-3 ${isChosen ? "border-flame-600 bg-flame-50/40" : "border-line"}`}
              >
                <label className="flex flex-1 cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isChosen}
                    onChange={() => toggleUniversity(university.id)}
                    className="mt-0.5 accent-flame-700"
                  />
                  <span>
                    <span className="block font-medium text-ink-950">{university.short_name ?? university.name}</span>
                    <span className="block text-xs text-ink-600">{university.name}</span>
                  </span>
                </label>
                {isChosen && (
                  <label className="flex shrink-0 items-center gap-1 text-xs text-ink-600">
                    <input
                      type="radio"
                      name="preferred"
                      checked={preferred === university.id}
                      onChange={() => setPreferred(university.id)}
                      className="accent-flame-700"
                    />
                    Preferred
                  </label>
                )}
              </div>
            );
          })}
        </div>
        {chosen.length > 0 && !preferred && (
          <p className="mt-2 text-xs text-amber-ink">Choose one of your universities as preferred.</p>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="programme" className="label">Programme of study (if known)</label>
          <input id="programme" value={programme} onChange={(event) => setProgramme(event.target.value)} className={ui.input} placeholder="e.g. BSc Accounting" />
        </div>
        <div>
          <label htmlFor="status" className="label">Admission status</label>
          <select id="status" value={status} onChange={(event) => setStatus(event.target.value)} className={ui.input}>
            {Object.entries(ADMISSION_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <p className="hint">You can change this at any time. We use it to send relevant reminders, not to decide anything for you.</p>
        </div>
        <div>
          <label htmlFor="year" className="label">Expected academic year</label>
          <input id="year" value={year} onChange={(event) => setYear(event.target.value)} className={ui.input} placeholder="2027/2028" />
        </div>
        <div>
          <label htmlFor="arrival" className="label">Expected arrival date (if known)</label>
          <input id="arrival" type="date" value={arrival} onChange={(event) => setArrival(event.target.value)} className={ui.input} />
        </div>
      </section>

      <div className="border-t border-line pt-4">
        <button type="submit" className={ui.btn} disabled={pending}>
          {pending ? "Saving…" : "Save academic profile"}
        </button>
      </div>
    </form>
  );
}
