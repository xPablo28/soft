import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { adminOverview, recentAudit } from "@/lib/admin";
import { PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const user = await requireStaff();
  const [overview, audit] = await Promise.all([adminOverview(), recentAudit(8)]);
  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAdmin ? "Administrator" : "Customer support"}
        title="Platform overview"
        description="Figures are live counts from the database and the ledger. There are no placeholder statistics."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Active students" value={String(overview.students)} href="/admin/students" />
        <Tile label="Hostel managers" value={String(overview.managers)} href="/admin/managers" />
        <Tile label="Approved hostels" value={String(overview.approved_hostels)} href="/admin/hostels" note={`${overview.pending_hostels} awaiting verification`} />
        <Tile label="Ambassadors" value={String(overview.ambassadors)} href="/admin/ambassadors" />
        <Tile label="Live bookings" value={String(overview.live_bookings)} href="/admin/bookings" />
        <Tile label="Reservations awaiting manager" value={String(overview.reservations_awaiting_manager)} href="/admin/reservations" />
        <Tile label="Open support tickets" value={String(overview.open_tickets)} href="/admin/support" />
        <Tile
          label="Reservations needing action"
          value={String(overview.reservations_requiring_action)}
          href="/admin/reservations?status=rejected"
          note="Rejected allocations awaiting a refund decision"
          tone={overview.reservations_requiring_action > 0 ? "warn" : undefined}
        />
      </div>

      {isAdmin && (
        <section className={`${ui.card}`}>
          <div className="flex items-center justify-between">
            <h2 className={ui.h2}>Platform finance</h2>
            <Link href="/admin/finance" className="text-sm text-flame-700 hover:underline">Open finance</Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Money label="Reservation fees" value={overview.revenue_reservation_minor} />
            <Money label="Accommodation commission" value={overview.revenue_commission_minor} />
            <Money label="Manager payable" value={overview.manager_payable_minor} />
            <Money label="Ambassador payable" value={overview.ambassador_payable_minor} />
            <Money label="Refunds in progress" value={overview.refunds_minor} />
          </div>
          <p className="mt-3 text-xs text-ink-500">
            Commission, payables and refunds are separate categories. Manager compensation for one-month reservations
            appears under settlements.
          </p>
        </section>
      )}

      <section className={ui.card}>
        <div className="flex items-center justify-between">
          <h2 className={ui.h2}>Recent actions</h2>
          <Link href="/admin/audit" className="text-sm text-flame-700 hover:underline">Full audit log</Link>
        </div>
        <ul className="mt-3 divide-y divide-line text-sm">
          {audit.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span>
                <span className="font-medium text-ink-950">{entry.action}</span>
                {entry.entity_type && <span className="text-ink-500"> · {entry.entity_type}</span>}
                {entry.actor_name && <span className="text-ink-500"> · {entry.actor_name}</span>}
              </span>
              <span className="text-xs text-ink-400">{formatDateTime(entry.created_at)}</span>
            </li>
          ))}
          {audit.length === 0 && <li className="py-3 text-sm text-ink-500">No actions recorded yet.</li>}
        </ul>
      </section>
    </div>
  );
}

function Tile({ label, value, href, note, tone }: { label: string; value: string; href: string; note?: string; tone?: "warn" }) {
  return (
    <Link href={href} className={`${ui.cardTight} block transition hover:border-ink-400 ${tone === "warn" ? "border-amber-ink/40 bg-amber-bg/40" : ""}`}>
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink-950">{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-ink-500">{note}</p>}
    </Link>
  );
}

function Money({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-ink-950">{formatMoney(Number(value))}</p>
    </div>
  );
}
