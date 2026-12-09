import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { recentAudit } from "@/lib/admin";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };

const ENTITY_FILTERS = [
  { value: "", label: "All" },
  { value: "reservation", label: "Reservations" },
  { value: "booking", label: "Bookings" },
  { value: "hostel", label: "Hostels" },
  { value: "user", label: "Accounts" },
  { value: "settlement", label: "Settlements" },
  { value: "ambassador", label: "Ambassadors" },
  { value: "support_ticket", label: "Support" },
];

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ entity?: string }> }) {
  await requireAdmin();
  const { entity } = await searchParams;
  const active = ENTITY_FILTERS.some((filter) => filter.value === entity && filter.value) ? entity : undefined;
  const entries = await recentAudit(200, active);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Audit log"
        description="Every sensitive action records who did it, from which role, and against which record. Entries are never edited or deleted by the application."
      />
      <div className="flex flex-wrap gap-2">
        {ENTITY_FILTERS.map((filter) => (
          <Link key={filter.value || "all"} href={filter.value ? `/admin/audit?entity=${filter.value}` : "/admin/audit"} className={`${ui.btnSmall} ${(active ?? "") === filter.value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {filter.label}
          </Link>
        ))}
      </div>
      {entries.length === 0 ? (
        <EmptyState title="No entries" description="Actions appear here as staff and managers use the platform." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>When</th>
                <th className={ui.th}>Action</th>
                <th className={ui.th}>Actor</th>
                <th className={ui.th}>Entity</th>
                <th className={ui.th}>Detail</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className={ui.td}><span className="whitespace-nowrap text-xs">{formatDateTime(entry.created_at)}</span></td>
                  <td className={ui.td}><span className="font-mono text-xs">{entry.action}</span></td>
                  <td className={ui.td}>{entry.actor_name ?? "system"}<span className="block text-[11px] text-ink-500">{entry.actor_role ?? "—"}</span></td>
                  <td className={ui.td}>{entry.entity_type ?? "—"}<span className="block font-mono text-[10px] text-ink-400">{entry.entity_id ?? ""}</span></td>
                  <td className={ui.td}><code className="block max-w-md break-all text-[10px] text-ink-600">{JSON.stringify(entry.detail)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
