import { getResearchRows, buildStudentMetrics, buildManagerMetrics } from "@/lib/responses";
import { buildReportData, PACKAGE_ORDER, INTEREST_ORDER, AFFORDABILITY_ORDER, COMMITMENT_ORDER } from "@/lib/chart-data";
import { ReportCharts } from "@/components/ReportCharts";
import { Card, StatCard, ButtonLink } from "@/components/ui";
import { formatCedis, PACKAGES, LOCATIONS } from "@/lib/study";

export const dynamic = "force-dynamic";
export const metadata = { title: "Charts & report" };

function summaryLine(items: { label: string; value: number }[]): string {
  const active = items.filter((i) => i.value > 0);
  const total = active.reduce((sum, i) => sum + i.value, 0);
  if (total === 0) return "No data yet.";
  const top = [...active].sort((a, b) => b.value - a.value)[0];
  return `${top.label}: ${top.value} of ${total} (${Math.round((top.value / total) * 100)}%).`;
}

export default async function ReportsPage() {
  const [students, managers] = await Promise.all([getResearchRows("student"), getResearchRows("manager")]);
  const data = buildReportData(students, managers);
  const studentMetrics = buildStudentMetrics(students);
  const managerMetrics = buildManagerMetrics(managers);

  const prices = students
    .map((r) => Number((r.record as { maximum_monthly_reservation_price: string }).maximum_monthly_reservation_price))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const median = prices.length === 0 ? null : prices[Math.floor(prices.length / 2)];
  const average = prices.length === 0 ? null : Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);

  const packageRows = PACKAGE_ORDER.map((p) => ({ label: p.label, value: studentMetrics.packageCounts[p.value] ?? 0 }));
  const interestRows = INTEREST_ORDER.map((p) => ({ label: p.label, value: studentMetrics.interestCounts[p.value] ?? 0 }));
  const affordabilityRows = AFFORDABILITY_ORDER.map((p) => ({
    label: p.label,
    value: studentMetrics.affordabilityCounts[p.value] ?? 0,
  }));
  const commitmentRows = COMMITMENT_ORDER.map((p) => ({ label: p.label, value: managerMetrics.commitmentCounts[p.value] ?? 0 }));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink-950">Charts &amp; report</h1>
          <p className="mt-1 text-sm text-ink-600">
            All figures are calculated from submitted responses only. {students.length} student and {managers.length}{" "}
            hostel manager responses.
          </p>
        </div>
        <ButtonLink href="/admin/data" variant="primary">
          Export research data
        </ButtonLink>
      </div>

      {students.length + managers.length === 0 ? (
        <Card className="mt-5" title="No data collected yet">
          <p className="px-4 py-10 text-center text-sm text-ink-500">
            No survey responses have been collected yet. Charts will appear automatically as responses are submitted.
          </p>
        </Card>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Student responses" value={students.length} emphasis />
            <StatCard label="Manager responses" value={managers.length} emphasis />
            <StatCard
              label="Median max. price"
              value={formatCedis(median)}
              hint="One-month reservation, student answers"
            />
            <StatCard label="Average max. price" value={formatCedis(average)} hint="Student answers" />
          </div>

          <div className="mt-5">
            <ReportCharts data={data} />
          </div>

          <Card className="mt-5" title="Summary of findings" description="Short statements derived directly from the counts above.">
            <div className="grid gap-px bg-line sm:grid-cols-2">
              <SummaryBlock
                title="Student platform interest"
                body={summaryLine(interestRows)}
                extra={`${studentMetrics.interested} of ${students.length} students said they would definitely or probably use the platform.`}
              />
              <SummaryBlock
                title="Preferred reservation package"
                body={summaryLine(packageRows)}
                extra="The most frequently selected option is listed first."
              />
              <SummaryBlock title="Price affordability" body={summaryLine(affordabilityRows)} />
              <SummaryBlock
                title="Manager participation"
                body={summaryLine([
                  { label: "Yes", value: managerMetrics.interestCounts.yes ?? 0 },
                  { label: "No", value: managerMetrics.interestCounts.no ?? 0 },
                  { label: "Unsure", value: managerMetrics.interestCounts.unsure ?? 0 },
                ])}
                extra={`${managerMetrics.accept140} managers accepted GH₵140 for a one-month commitment.`}
              />
              <SummaryBlock
                title="Maximum commitment offered"
                body={summaryLine(commitmentRows)}
              />
              <SummaryBlock
                title="Reservation slots"
                body={
                  managerMetrics.averageSlots === null
                    ? "No data yet."
                    : `Average of ${managerMetrics.averageSlots.toFixed(1)} reservation slots per hostel manager.`
                }
              />
            </div>
          </Card>

          <Card className="mt-5" title="Breakdown by research location" description="Counts of responses by campus.">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-left text-[11px] uppercase tracking-wide text-ink-500">
                  <th className="px-4 py-2.5 font-medium">Location</th>
                  <th className="px-4 py-2.5 text-right font-medium">Students</th>
                  <th className="px-4 py-2.5 text-right font-medium">Hostel managers</th>
                </tr>
              </thead>
              <tbody>
                {LOCATIONS.map((location) => (
                  <tr key={location.value} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5 text-ink-800">{location.label}</td>
                    <td className="tabular px-4 py-2.5 text-right text-ink-900">
                      {students.filter((s) => s.record.location === location.value).length}
                    </td>
                    <td className="tabular px-4 py-2.5 text-right text-ink-900">
                      {managers.filter((m) => m.record.location === location.value).length}
                    </td>
                  </tr>
                ))}
                <tr className="bg-paper font-medium">
                  <td className="px-4 py-2.5 text-ink-950">Total</td>
                  <td className="tabular px-4 py-2.5 text-right text-ink-950">{students.length}</td>
                  <td className="tabular px-4 py-2.5 text-right text-ink-950">{managers.length}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          <p className="mt-4 text-xs leading-relaxed text-ink-500">
            Note: percentages are calculated against responses collected so far ({students.length} students,{" "}
            {managers.length} hostel managers). The planned sample is 50 students and 10 hostel managers across{" "}
            {PACKAGES.length === 3 ? "the two research locations" : "the research locations"}. Charts do not extrapolate
            beyond collected data.
          </p>
        </>
      )}
    </div>
  );
}

function SummaryBlock({ title, body, extra }: { title: string; body: string; extra?: string }) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <h3 className="text-xs font-medium uppercase tracking-wide text-ink-500">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-ink-900">{body}</p>
      {extra && <p className="mt-1 text-xs leading-relaxed text-ink-500">{extra}</p>}
    </div>
  );
}
