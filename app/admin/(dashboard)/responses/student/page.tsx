import { Suspense } from "react";
import Link from "next/link";
import { parseFilters, filtersToQuery } from "@/lib/filters";
import { applyFilters, buildStudentMetrics, getResearchRows, summariseRow } from "@/lib/responses";
import { FilterBar } from "@/components/FilterBar";
import { ResponseTable } from "@/components/ResponseTable";
import { Card, StatCard } from "@/components/ui";
import { formatCedis, PACKAGES } from "@/lib/study";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student responses" };

const PAGE_SIZE = 25;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function toParamString(params: Record<string, string | string[] | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value) sp.set(key, value);
  }
  return sp.toString();
}

export default async function StudentResponsesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = toParamString(params);
  const sp = new URLSearchParams(query);
  const filters = parseFilters(sp);
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);

  const all = await getResearchRows("student");
  const filtered = applyFilters("student", all, filters);
  const metrics = buildStudentMetrics(filtered);
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => summariseRow("student", row));

  const filterQuery = filtersToQuery(filters);
  const linkQuery = (target: number) => {
    const linkParams = new URLSearchParams(filterQuery.replace(/^\?/, ""));
    if (target > 1) linkParams.set("page", String(target));
    const qs = linkParams.toString();
    return qs ? `?${qs}` : "";
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink-950">Student responses</h1>
          <p className="mt-1 text-sm text-ink-600">Individual submissions from the student questionnaire.</p>
        </div>
        <a
          href={`/api/admin/export?dataset=students${filterQuery.replace("?", "&")}`}
          className="inline-flex h-9 items-center rounded-sm border border-line-strong bg-surface px-3 text-xs font-medium text-ink-700 hover:border-ink-400"
        >
          Export all students (CSV)
        </a>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Matching responses" value={metrics.total} hint={`${all.length} collected in total`} emphasis />
        <StatCard label="ATU" value={metrics.atu} hint="Matching location filter" />
        <StatCard label="UG City Campus" value={metrics.cityCampus} hint="Matching location filter" />
        <StatCard
          label="Average max. price"
          value={formatCedis(
            filtered.length === 0
              ? null
              : Math.round(
                  filtered
                    .map((r) => Number((r.record as { maximum_monthly_reservation_price: string }).maximum_monthly_reservation_price))
                    .reduce((a, b) => a + b, 0) / filtered.length,
                ),
          )}
          hint="For a one-month reservation"
        />
      </div>

      <div className="mt-5">
        <Suspense fallback={<div className="h-16 border border-line bg-surface" />}>
          <FilterBar type="student" initial={filters} total={all.length} matched={filtered.length} />
        </Suspense>
      </div>

      <Card className="mt-4">
        <ResponseTable rows={rows} type="student" page={page} pageCount={pageCount} query={filterQuery} />
      </Card>

      {pageCount > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={linkQuery(page - 1)} className="font-medium text-forest-700 hover:underline">
              ← Previous
            </Link>
          ) : (
            <span className="text-ink-400">← Previous</span>
          )}
          <span className="text-xs text-ink-500">
            Page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={linkQuery(page + 1)} className="font-medium text-forest-700 hover:underline">
              Next →
            </Link>
          ) : (
            <span className="text-ink-400">Next →</span>
          )}
        </nav>
      )}

      <Card className="mt-6" title="Package distribution in the current view">
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {[...PACKAGES.map((p) => ({ value: p.value, label: `${p.label} (${p.price})` })), { value: "none", label: "None" }].map(
            (pkg) => (
              <div key={pkg.value} className="bg-surface px-4 py-3">
                <dt className="text-xs text-ink-500">{pkg.label}</dt>
                <dd className="tabular mt-1 text-lg font-semibold text-ink-950">{metrics.packageCounts[pkg.value] ?? 0}</dd>
              </div>
            ),
          )}
        </dl>
      </Card>
    </div>
  );
}
