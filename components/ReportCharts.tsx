"use client";

import { CategoryBarChart, StackedPriorityChart, VerticalBarChart, type ChartDatum } from "./charts";

export type ReportData = {
  hasStudents: boolean;
  hasManagers: boolean;
  studentsByLocation: ChartDatum[];
  educationalStatus: ChartDatum[];
  platformInterest: ChartDatum[];
  packages: ChartDatum[];
  affordability: ChartDatum[];
  managerInterest: ChartDatum[];
  managerAccept140: ChartDatum[];
  commitment: ChartDatum[];
  priorities: { label: string; values: number[] }[];
  scale: string[];
};

function ChartCard({
  title,
  note,
  children,
  wide,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`border border-line bg-surface ${wide ? "lg:col-span-2" : ""}`}>
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-950">{title}</h2>
        {note && <p className="mt-0.5 text-xs text-ink-500">{note}</p>}
      </div>
      <div className="px-2 py-3 sm:px-3">{children}</div>
    </div>
  );
}

function NoResponses({ label }: { label: string }) {
  return (
    <div className="flex h-[240px] items-center justify-center border border-dashed border-line px-4">
      <p className="max-w-xs text-center text-sm text-ink-500">{label}</p>
    </div>
  );
}

export function ReportCharts({ data }: { data: ReportData }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="1. Student responses by location" note="Where each student interview took place.">
        {data.hasStudents ? <CategoryBarChart data={data.studentsByLocation} /> : <NoResponses label="No student responses yet." />}
      </ChartCard>

      <ChartCard title="2. Educational status distribution" note="Current status of student respondents.">
        {data.hasStudents ? <CategoryBarChart data={data.educationalStatus} /> : <NoResponses label="No student responses yet." />}
      </ChartCard>

      <ChartCard title="3. Student interest in the platform" note="Would you use an online discovery and reservation platform?">
        {data.hasStudents ? <CategoryBarChart data={data.platformInterest} /> : <NoResponses label="No student responses yet." />}
      </ChartCard>

      <ChartCard title="4. Reservation package preferences" note="Which package students would most likely choose.">
        {data.hasStudents ? <VerticalBarChart data={data.packages} /> : <NoResponses label="No student responses yet." />}
      </ChartCard>

      <ChartCard title="5. Price affordability distribution" note="How students described the listed reservation prices.">
        {data.hasStudents ? <CategoryBarChart data={data.affordability} /> : <NoResponses label="No student responses yet." />}
      </ChartCard>

      <ChartCard title="6. Hostel manager participation interest" note="Interest in receiving advance reservation requests.">
        {data.hasManagers ? <CategoryBarChart data={data.managerInterest} /> : <NoResponses label="No hostel manager responses yet." />}
      </ChartCard>

      <ChartCard title="7. Manager willingness to accept GH₵140" note="One-month commitment in exchange for GH₵140 compensation.">
        {data.hasManagers ? <CategoryBarChart data={data.managerAccept140} /> : <NoResponses label="No hostel manager responses yet." />}
      </ChartCard>

      <ChartCard title="8. Maximum reservation duration managers would offer">
        {data.hasManagers ? <CategoryBarChart data={data.commitment} /> : <NoResponses label="No hostel manager responses yet." />}
      </ChartCard>

      <ChartCard title="Hostel selection factors" note="Importance ratings from the student survey, stacked by rating." wide>
        {data.hasStudents ? (
          <StackedPriorityChart rows={data.priorities} scaleLabels={data.scale} />
        ) : (
          <NoResponses label="No student responses yet." />
        )}
      </ChartCard>
    </div>
  );
}
