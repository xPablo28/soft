"use client";

import { sectionAnsweredCount } from "@/lib/validation";
import type { SectionDef, SurveyType } from "@/lib/study";
import type { SurveyAnswers } from "@/lib/validation";

export function SectionProgress({
  sections,
  current,
  type,
  answers,
  onSelect,
}: {
  sections: SectionDef[];
  current: number;
  type: SurveyType;
  answers: SurveyAnswers;
  onSelect: (index: number) => void;
}) {
  return (
    <nav aria-label="Survey sections" className="mt-4">
      <ol className="flex flex-wrap gap-1.5">
        {sections.map((section, index) => {
          const { done, total } = sectionAnsweredCount(type, section.id, answers);
          const complete = total > 0 && done === total;
          const active = index === current;
          const letter = String.fromCharCode(65 + index);
          return (
            <li key={section.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={active ? "step" : undefined}
                className={`flex min-h-9 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-medium ${
                  active
                    ? "border-forest-600 bg-forest-50 text-forest-800"
                    : complete
                      ? "border-line bg-surface text-ink-600"
                      : "border-line bg-surface text-ink-500"
                }`}
              >
                <span aria-hidden="true" className={complete && !active ? "text-forest-600" : undefined}>
                  {complete ? "✓" : letter}
                </span>
                <span className="hidden sm:inline">{section.title.replace(/^Section [A-E]: /, "")}</span>
                <span className="sm:hidden">Section {letter}</span>
                <span className="tabular text-ink-400">
                  {done}/{total}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
