import Link from "next/link";
import { getResearchRows, buildStudentMetrics, buildManagerMetrics } from "@/lib/responses";
import { getSession } from "@/lib/auth";
import { Card, EmptyState, StatCard, ButtonLink } from "@/components/ui";
import { formatCedis, PACKAGES } from "@/lib/study";

export const dynamic = "force-dynamic";
export const metadata = { title: "Research overview" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Accra",
});

export default async function OverviewPage() {
  const session = await getSession();
  const [students, managers] = await Promise.all([getResearchRows("student"), getResearchRows("manager")]);
  const studentMetrics = buildStudentMetrics(students);
  const managerMetrics = buildManagerMetrics(managers);

  const total = students.length + managers.length;
  const invalid = [...students, ...managers].filter((r) => r.integrity.status === "invalid").length;
  const review = [...students, ...managers].filter((r) => r.integrity.status === "review").length;
  const lastSubmitted = [...students, ...managers]
    .map((r) => new Date(r.record.created_at))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const packageLabel = studentMetrics.mostPreferredPackage
    ? [...PACKAGES.map((p) => ({ value: p.value, label: `${p.label} (${p.price})` })), { value: "none", label: "None" }].find(
        (p) => p.value === studentMetrics.mostPreferredPackage?.value,
      )?.label ?? studentMetrics.mostPreferredPackage.value
    : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink-950">Research overview</h1>
          <p className="mt-1 text-sm text-ink-600">
            Live totals from submitted questionnaires. Signed in as {session?.user.email}.
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/admin/reports">View charts</ButtonLink>
          <ButtonLink href="/admin/data" variant="primary">
            Export data
          </ButtonLink>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total responses" value={total} hint="Both surveys combined" emphasis />
        <StatCard label="Student respondents" value={studentMetrics.total} hint="Target: 50" />
        <StatCard label="Hostel managers" value={managerMetrics.total} hint="Target: 10" />
        <StatCard
          label="Last submission"
          value={lastSubmitted ? dateFormat.format(lastSubmitted) : "None yet"}
          hint="Africa/Accra time"
        />
      </div>

      {total === 0 ? (
        <Card className="mt-5" title="No data collected yet">
          <EmptyState
            title="No survey responses have been collected yet."
            description="Share the survey link with respondents. Totals, charts and exports update automatically as responses arrive."
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <Card
              title="Student research"
              description="Key measures across collected student responses."
              actions={<ButtonLink href="/admin/responses/student">Open responses</ButtonLink>}
            >
              <dl className="grid grid-cols-2 gap-px bg-line">
                <Metric label="Total students" value={studentMetrics.total} />
                <Metric label="ATU" value={studentMetrics.atu} />
                <Metric label="UG City Campus" value={studentMetrics.cityCampus} />
                <Metric label="Awaiting admission" value={studentMetrics.awaitingAdmission} />
                <Metric label="Interested in platform" value={studentMetrics.interested} hint="Definitely or probably" />
                <Metric label="Willing to pay" value={studentMetrics.willingToPay} hint="Definitely or probably" />
                <Metric label="Most preferred package" value={packageLabel ?? "No data"} small />
                <Metric
                  label="Average max. price (1 month)"
                  value={averageMaxPrice(students)}
                  small
                  hint="Mean of stated maximum"
                />
              </dl>
            </Card>

            <Card
              title="Hostel manager research"
              description="Participation and reservation model indicators."
              actions={<ButtonLink href="/admin/responses/manager">Open responses</ButtonLink>}
            >
              <dl className="grid grid-cols-2 gap-px bg-line">
                <Metric label="Managers interviewed" value={managerMetrics.total} />
                <Metric label="Interested in participating" value={managerMetrics.interested} hint="Answered Yes" />
                <Metric label="Would hold for 1 month" value={managerMetrics.holdOneMonth} />
                <Metric label="Accept GH₵140" value={managerMetrics.accept140} hint="Answered Yes" />
                <Metric
                  label="Average reservation slots"
                  value={managerMetrics.averageSlots === null ? "No data" : managerMetrics.averageSlots.toFixed(1)}
                  small
                />
                <Metric label="Concerns raised" value={managerMetrics.concerns.length} small hint="Free-text responses" />
              </dl>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card title="Data quality" description="Every stored response is re-checked against the questionnaire rules.">
              <dl className="grid grid-cols-3 gap-px bg-line">
                <Metric label="Valid" value={total - invalid - review} tone="good" />
                <Metric label="Needs review" value={review} tone="warn" />
                <Metric label="Invalid" value={invalid} tone="bad" />
              </dl>
              <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-500">
                &ldquo;Needs review&rdquo; marks internally inconsistent answers (for example, selecting no package but
                stating willingness to pay). Records are never altered; the flags help the team check them.
              </p>
            </Card>

            <Card title="Research targets" description="Progress against the planned sample.">
              <div className="space-y-4 p-4">
                <Progress label="Student responses" current={studentMetrics.total} target={50} />
                <Progress label="Hostel manager responses" current={managerMetrics.total} target={10} />
                <p className="border-t border-line pt-3 text-xs leading-relaxed text-ink-500">
                  Targets are the planned sample for this study, not collected results. Counts shown are actual
                  submissions.
                </p>
              </div>
            </Card>
          </div>
        </>
      )}

      {managerMetrics.concerns.length > 0 && (
        <Card
          className="mt-5"
          title="Main concerns raised by managers"
          description="Written answers to the final question, shown verbatim."
        >
          <ul className="divide-y divide-line">
            {managerMetrics.concerns.slice(0, 6).map((concern) => (
              <li key={concern.reference} className="px-4 py-3">
                <p className="text-sm leading-relaxed text-ink-800">{concern.text}</p>
                <p className="mt-1 text-xs text-ink-500">
                  {concern.hostelName} · {concern.reference}
                </p>
              </li>
            ))}
          </ul>
          {managerMetrics.concerns.length > 6 && (
            <p className="border-t border-line px-4 py-2.5 text-xs text-ink-500">
              {managerMetrics.concerns.length - 6} more in{" "}
              <Link href="/admin/responses/manager" className="underline underline-offset-2">
                manager responses
              </Link>
              .
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

function averageMaxPrice(rows: Awaited<ReturnType<typeof getResearchRows>>): string {
  const values = rows
    .map((row) => Number((row.record as { maximum_monthly_reservation_price?: string }).maximum_monthly_reservation_price))
    .filter((n) => Number.isFinite(n));
  if (values.length === 0) return "No data";
  return formatCedis(Math.round(values.reduce((a, b) => a + b, 0) / values.length));
}

function Metric({
  label,
  value,
  hint,
  small,
  tone,
}: {
  label: string;
  value: string | number;
  hint?: string;
  small?: boolean;
  tone?: "good" | "warn" | "bad";
}) {
  const color =
    tone === "bad" ? "text-red-ink" : tone === "warn" ? "text-amber-ink" : tone === "good" ? "text-forest-700" : "text-ink-950";
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className={`tabular mt-1 font-semibold leading-tight ${small ? "text-base" : "text-xl"} ${color}`}>{value}</dd>
      {hint && <p className="mt-0.5 text-[11px] leading-snug text-ink-400">{hint}</p>}
    </div>
  );
}

function Progress({ label, current, target }: { label: string; current: number; target: number }) {
  const percent = Math.min(100, Math.round((current / target) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-800">{label}</span>
        <span className="tabular text-ink-600">
          {current} / {target}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-forest-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
