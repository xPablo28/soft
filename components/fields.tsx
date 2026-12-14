"use client";

import type { FieldDef } from "@/lib/study";
import type { SurveyAnswers } from "@/lib/validation";

type Props = {
  field: FieldDef;
  index?: number;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
  /** Writes the free-text value behind an "Other" option. */
  others?: (name: string, value: string) => void;
  allAnswers?: SurveyAnswers;
};

const controlClass =
  "w-full rounded-sm border border-line-strong bg-surface px-3.5 text-[15px] text-ink-950 placeholder:text-ink-400 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-100";

function FieldLabel({
  field,
  index,
  id,
}: {
  field: FieldDef;
  index?: number;
  id: string;
}) {
  // A rating matrix must always be completed in full.
  const required = field.kind === "matrix" || ("required" in field && field.required !== false);
  return (
    <div className="mb-2">
      <label htmlFor={id} className="block text-[15px] font-medium leading-snug text-ink-950">
        {index !== undefined && <span className="tabular mr-1.5 text-ink-400">{index}.</span>}
        {field.label}
        {required ? (
          <span className="ml-1 text-red-ink" aria-hidden="true">
            *
          </span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-ink-400">(optional)</span>
        )}
      </label>
      {field.help && <p className="mt-1 text-[13px] leading-relaxed text-ink-500">{field.help}</p>}
    </div>
  );
}

function ErrorText({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-1.5 text-[13px] font-medium text-red-ink">
      {error}
    </p>
  );
}

function OtherInput({
  field,
  value,
  onChange,
  show,
  required,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (value: string) => void;
  show: boolean;
  required?: boolean;
}) {
  if (!("otherField" in field) || !field.otherField || !show) return null;
  return (
    <div className="mt-2 pl-1">
      <label htmlFor={field.otherField} className="sr-only">
        Specify other
      </label>
      <input
        id={field.otherField}
        type="text"
        maxLength={240}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={required ? "Please specify (required)" : "Please specify"}
        className={`${controlClass} h-11`}
      />
    </div>
  );
}

export function FieldInput({ field, index, value, error, onChange, others, allAnswers }: Props) {
  const id = `field-${field.name}`;

  if (field.kind === "single") {
    const otherTrigger = field.requiredOtherFor;
    const selected = typeof value === "string" ? value : "";
    return (
      <fieldset aria-describedby={error ? `${id}-error` : undefined}>
        <legend className="sr-only">{field.label}</legend>
        <FieldLabel field={field} index={index} id={id} />
        <div
          className={`grid gap-2 ${field.options.length > 4 ? "sm:grid-cols-2" : ""}`}
          role="radiogroup"
          aria-labelledby={id}
        >
          {field.options.map((option) => {
            const optionId = `${id}-${option.value}`;
            const active = selected === option.value;
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className={`flex min-h-11 cursor-pointer items-center gap-3 border px-3.5 py-2.5 text-[15px] leading-snug ${
                  active ? "border-forest-600 bg-forest-50 text-ink-950" : "border-line bg-surface text-ink-700 hover:border-line-strong"
                }`}
              >
                <input
                  id={optionId}
                  type="radio"
                  name={field.name}
                  value={option.value}
                  checked={active}
                  onChange={() => onChange(option.value)}
                  className="h-4.5 w-4.5 shrink-0 accent-forest-600"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
        <OtherInput
          field={field}
          value={allAnswers?.[field.otherField ?? ""]}
          onChange={(v) => others?.(field.otherField ?? "", v)}
          show={Boolean(otherTrigger && selected === otherTrigger)}
          required
        />
        <ErrorText error={error} />
      </fieldset>
    );
  }

  if (field.kind === "multi") {
    const selected = Array.isArray(value) ? (value as string[]) : [];
    return (
      <fieldset>
        <legend className="sr-only">{field.label}</legend>
        <FieldLabel field={field} index={index} id={id} />
        <div className="grid gap-2 sm:grid-cols-2">
          {field.options.map((option) => {
            const optionId = `${id}-${option.value}`;
            const active = selected.includes(option.value);
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className={`flex min-h-11 cursor-pointer items-center gap-3 border px-3.5 py-2.5 text-[15px] leading-snug ${
                  active ? "border-forest-600 bg-forest-50 text-ink-950" : "border-line bg-surface text-ink-700 hover:border-line-strong"
                }`}
              >
                <input
                  id={optionId}
                  type="checkbox"
                  name={field.name}
                  value={option.value}
                  checked={active}
                  onChange={(e) => {
                    if (e.target.checked) onChange([...selected, option.value]);
                    else onChange(selected.filter((v) => v !== option.value));
                  }}
                  className="h-4.5 w-4.5 shrink-0 accent-forest-600"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
        <OtherInput
          field={field}
          value={allAnswers?.[field.otherField ?? ""]}
          onChange={(v) => others?.(field.otherField ?? "", v)}
          show={selected.includes("other")}
        />
        <ErrorText error={error} />
      </fieldset>
    );
  }

  if (field.kind === "matrix") {
    const ratings = (value && typeof value === "object" ? value : {}) as Record<string, string>;
    return (
      <fieldset>
        <legend className="sr-only">{field.label}</legend>
        <FieldLabel field={field} index={index} id={id} />
        <div className="border border-line">
          <div className="grid grid-cols-[minmax(0,1fr)_repeat(5,2.4rem)] items-end gap-x-1 border-b border-line bg-paper px-3 py-2 sm:grid-cols-[minmax(0,1fr)_repeat(5,minmax(0,1fr))]">
            <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Factor</span>
            {field.scale.map((scale, i) => (
              <span key={scale.value} className="text-center text-[11px] leading-tight text-ink-600">
                <span className="block font-semibold text-ink-800">{i + 1}</span>
                <span className="hidden sm:block">{scale.label.replace(/^Extremely /, "Extremely ")}</span>
              </span>
            ))}
          </div>
          {field.rows.map((row, rowIndex) => (
            <div
              key={row.key}
              className={`grid grid-cols-[minmax(0,1fr)_repeat(5,2.4rem)] items-center gap-x-1 px-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_repeat(5,minmax(0,1fr))] ${
                rowIndex > 0 ? "border-t border-line" : ""
              }`}
            >
              <span className="pr-2 text-sm leading-snug text-ink-800">{row.label}</span>
              {field.scale.map((scale) => {
                const optionId = `${id}-${row.key}-${scale.value}`;
                const active = ratings[row.key] === scale.value;
                return (
                  <label
                    key={scale.value}
                    htmlFor={optionId}
                    title={scale.label}
                    className={`mx-auto flex h-11 w-full max-w-11 cursor-pointer items-center justify-center rounded-sm border ${
                      active ? "border-forest-600 bg-forest-50" : "border-transparent hover:border-line-strong"
                    }`}
                  >
                    <span className="sr-only">{`${row.label}: ${scale.label}`}</span>
                    <input
                      id={optionId}
                      type="radio"
                      name={`${field.name}-${row.key}`}
                      value={scale.value}
                      checked={active}
                      onChange={() => onChange({ ...ratings, [row.key]: scale.value })}
                      className="h-5 w-5 accent-forest-600"
                    />
                  </label>
                );
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-500">
          Scale:{" "}
          {field.scale.map((scale, i) => (
            <span key={scale.value}>
              {i + 1} {scale.label}
              {i < field.scale.length - 1 ? " · " : ""}
            </span>
          ))}
        </p>
        <ErrorText error={error} />
      </fieldset>
    );
  }

  if (field.kind === "number") {
    return (
      <div>
        <FieldLabel field={field} index={index} id={id} />
        <div className="relative">
          {field.suffix === "GH\u20b5" && (
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[15px] text-ink-500">
              GH₵
            </span>
          )}
          <input
            id={id}
            name={field.name}
            type="number"
            inputMode="decimal"
            min={field.min}
            max={field.max}
            step={field.integer ? 1 : "any"}
            value={typeof value === "number" ? value : typeof value === "string" ? value : ""}
            onChange={(e) => onChange(e.target.value === "" ? "" : e.target.value)}
            className={`${controlClass} h-12 tabular ${field.suffix === "GH\u20b5" ? "pl-14" : field.suffix ? "pr-20" : ""}`}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          {field.suffix && field.suffix !== "GH\u20b5" && (
            <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-sm text-ink-500">
              {field.suffix}
            </span>
          )}
        </div>
        <ErrorText error={error} />
      </div>
    );
  }

  if (field.kind === "textarea") {
    const text = typeof value === "string" ? value : "";
    return (
      <div>
        <FieldLabel field={field} index={index} id={id} />
        <textarea
          id={id}
          name={field.name}
          rows={4}
          maxLength={field.maxLength}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          className={`${controlClass} min-h-28 resize-y py-3 leading-relaxed`}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <div className="mt-1 flex justify-between gap-3">
          <ErrorText error={error} />
          {field.maxLength && (
            <span className="tabular ml-auto text-xs text-ink-400">
              {text.length}/{field.maxLength}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <FieldLabel field={field} index={index} id={id} />
      <input
        id={id}
        name={field.name}
        type="text"
        maxLength={field.maxLength}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder}
        className={`${controlClass} h-12`}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <ErrorText error={error} />
    </div>
  );
}
