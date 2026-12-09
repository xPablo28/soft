import { displayAnswer, locationLabel, SURVEY_META, type FieldDef, type SurveyType } from "@/lib/study";
import { IntegrityBadge, Card } from "./ui";

const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Africa/Accra",
});

type ResponseDetailProps = {
  type: SurveyType;
  sections: { id: string; title: string; fields: FieldDef[] }[];
  record: Record<string, unknown>;
  reference: string;
  location: string;
  createdAt: Date;
  integrity: { status: "valid" | "review" | "invalid"; issues: string[] };
};

function otherFor(field: FieldDef, record: Record<string, unknown>): string | null {
  if (!("otherField" in field) || !field.otherField) return null;
  const value = record[field.otherField];
  return typeof value === "string" && value.trim() ? value : null;
}

export function ResponseDetail({
  type,
  sections,
  record,
  reference,
  location,
  createdAt,
  integrity,
}: ResponseDetailProps) {
  return (
    <div>
      <Card>
        <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-ink-500">Reference</dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-ink-950">{reference}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Survey</dt>
            <dd className="mt-0.5 text-sm text-ink-900">{SURVEY_META[type].title}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Research location</dt>
            <dd className="mt-0.5 text-sm text-ink-900">{locationLabel(location)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Submitted</dt>
            <dd className="mt-0.5 text-sm text-ink-900">{formatter.format(new Date(createdAt))}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <span className="text-xs text-ink-500">Data quality:</span>
          <IntegrityBadge status={integrity.status} />
          {integrity.issues.length > 0 ? (
            <ul className="text-xs text-ink-600">
              {integrity.issues.map((issue) => (
                <li key={issue}>· {issue}</li>
              ))}
            </ul>
          ) : (
            <span className="text-xs text-ink-500">All questionnaire rules passed.</span>
          )}
        </div>
      </Card>

      <div className="mt-4 space-y-4">
        {sections.map((section) => (
          <Card key={section.id} title={section.title}>
            <dl className="divide-y divide-line">
              {section.fields.map((field) => (
                <div key={field.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-6">
                  <dt className="text-[13px] leading-snug text-ink-500">{field.label}</dt>
                  <dd className="whitespace-pre-wrap break-words text-sm text-ink-900">
                    {displayAnswer(field, record[field.name])}
                    {otherFor(field, record) && (
                      <span className="mt-1 block text-xs text-ink-600">Other: {otherFor(field, record)}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}
