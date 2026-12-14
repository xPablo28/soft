import Link from "next/link";
import { getResearchRows } from "@/lib/responses";
import { Card, StatCard } from "@/components/ui";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Exports" };

const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Accra",
});

type AuditRow = {
  id: string;
  actor_email: string | null;
  action: string;
  detail: Record<string, unknown>;
  created_at: Date;
};

const exportOptions = [
  {
    dataset: "students",
    title: "Student responses",
    description: "Every student submission: identifiers, location, date, all 25 answers and the data-quality flag.",
  },
  {
    dataset: "managers",
    title: "Hostel manager responses",
    description: "Every hostel manager submission with hostel details, reservation terms and concerns.",
  },
  {
    dataset: "combined",
    title: "Combined research dataset",
    description: "Both surveys in one file, with a survey_type column and every question as a separate column.",
  },
];

export default async function DataPage() {
  const [students, managers, auditRows] = await Promise.all([
    getResearchRows("student"),
    getResearchRows("manager"),
    sql<AuditRow>(
      `select id::text, actor_email, action, detail, created_at
         from admin_audit_log
        where action like 'export.%' or action like 'auth.%'
        order by created_at desc
        limit 12`,
    ),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold text-ink-950">Data &amp; exports</h1>
      <p className="mt-1 text-sm text-ink-600">
        Download the research dataset as CSV for analysis in Excel, Google Sheets, SPSS or R. Exports include the
        applied filters where relevant and are recorded in the access log.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Student rows" value={students.length} emphasis />
        <StatCard label="Manager rows" value={managers.length} emphasis />
        <StatCard
          label="Latest submission"
          value={
            [...students, ...managers]
              .map((r) => new Date(r.record.created_at))
              .sort((a, b) => b.getTime() - a.getTime())[0]
              ? formatter.format(
                  [...students, ...managers]
                    .map((r) => new Date(r.record.created_at))
                    .sort((a, b) => b.getTime() - a.getTime())[0],
                )
              : "None"
          }
        />
        <StatCard label="Storage" value="Server database" hint="Access restricted to signed-in administrators" />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {exportOptions.map((option) => (
          <div key={option.dataset} className="flex flex-col justify-between border border-line bg-surface p-4">
            <div>
              <h2 className="text-sm font-semibold text-ink-950">{option.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-600">{option.description}</p>
            </div>
            <a
              href={`/api/admin/export?dataset=${option.dataset}`}
              className="mt-4 inline-flex h-9 items-center justify-center rounded-sm bg-forest-700 px-3 text-xs font-semibold text-white hover:bg-forest-800"
            >
              Download CSV
            </a>
          </div>
        ))}
      </div>

      <Card
        className="mt-5"
        title="Filtered exports"
        description="Use the response pages to build a filtered view, then export exactly what you see."
      >
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="border border-line p-3">
            <h3 className="text-sm font-medium text-ink-900">By location, status, package or willingness to pay</h3>
            <p className="mt-1 text-xs text-ink-500">
              Open student responses, apply the filters you need and use &ldquo;Export current view&rdquo;.
            </p>
            <Link
              href="/admin/responses/student"
              className="mt-3 inline-flex h-8 items-center rounded-sm border border-line-strong px-2.5 text-xs font-medium text-ink-700"
            >
              Open student responses
            </Link>
          </div>
          <div className="border border-line p-3">
            <h3 className="text-sm font-medium text-ink-900">By manager interest</h3>
            <p className="mt-1 text-xs text-ink-500">
              Filter hostel managers by interest in participating, then export the filtered list.
            </p>
            <Link
              href="/admin/responses/manager"
              className="mt-3 inline-flex h-8 items-center rounded-sm border border-line-strong px-2.5 text-xs font-medium text-ink-700"
            >
              Open manager responses
            </Link>
          </div>
        </div>
      </Card>

      <Card className="mt-5" title="Recent access log" description="Sign-ins and exports, most recent first.">
        {auditRows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-ink-500">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {auditRows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-sm">
                <span className="text-ink-800">
                  {describeAction(row.action)}
                  {row.action === "export.download" && typeof row.detail?.dataset === "string" && (
                    <span className="text-ink-500"> · {String(row.detail.dataset)}</span>
                  )}
                </span>
                <span className="text-xs text-ink-500">
                  {row.actor_email ?? "unknown"} · {formatter.format(new Date(row.created_at))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function describeAction(action: string): string {
  switch (action) {
    case "auth.sign_in":
      return "Administrator signed in";
    case "auth.sign_out":
      return "Administrator signed out";
    case "auth.sign_in_failed":
      return "Failed sign-in attempt";
    case "export.download":
      return "Dataset exported";
    default:
      return action;
  }
}
