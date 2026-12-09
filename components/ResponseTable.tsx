import Link from "next/link";
import { IntegrityBadge } from "./ui";
import { locationShort } from "@/lib/study";
import type { ResponseListItem } from "@/lib/responses";
import { STUDENT_SECTIONS } from "@/lib/study";

const educationalStatusOptions =
  (STUDENT_SECTIONS[0].fields.find((f) => f.name === "educational_status") as
    | { options: { value: string; label: string }[] }
    | undefined)?.options ?? [];

const formatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Accra",
});

export function ResponseTable({
  rows,
  type,
  page,
  pageCount,
  query,
}: {
  rows: ResponseListItem[];
  type: "student" | "manager";
  page: number;
  pageCount: number;
  query: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-sm font-medium text-ink-800">No responses match the current view.</p>
        <p className="mt-1 text-sm text-ink-500">
          Clear the filters, or collect more responses from the survey link.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-paper text-left text-[11px] uppercase tracking-wide text-ink-500">
              <th scope="col" className="px-4 py-2.5 font-medium">Reference</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Location</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{type === "student" ? "Programme" : "Hostel"}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{type === "student" ? "Status" : "Hostel location"}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Submitted</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Quality</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-line last:border-0 hover:bg-paper">
                <td className="tabular whitespace-nowrap px-4 py-2.5 font-medium text-ink-950">
                  {row.reference}
                  <span className="block text-[11px] font-normal text-ink-400">#{row.id.slice(0, 8)}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-700">{locationShort(row.location)}</td>
                <td className="max-w-[220px] truncate px-3 py-2.5 text-ink-800" title={row.summary}>
                  {row.summary}
                </td>
                <td className="max-w-[180px] truncate px-3 py-2.5 text-ink-600" title={row.secondary}>
                  {type === "student"
                    ? educationalStatusOptions.find((o) => o.value === row.secondary)?.label ?? row.secondary
                    : row.secondary}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-ink-600">{formatter.format(new Date(row.createdAt))}</td>
                <td className="px-3 py-2.5">
                  <IntegrityBadge status={row.integrity} issues={row.issues} />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link
                    href={`/admin/responses/${type}/${row.id}${query}`}
                    className="text-xs font-medium text-forest-700 underline underline-offset-2 hover:text-forest-800"
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-xs text-ink-500">
        Page {page} of {Math.max(1, pageCount)}. {rows.length} row{rows.length === 1 ? "" : "s"} shown. Times are in
        Africa/Accra (GMT).
      </p>
    </div>
  );
}
