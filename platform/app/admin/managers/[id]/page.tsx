import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, DefinitionList, PageHeader } from "@/components/ui";
import { AccountAction } from "@/components/AccountAction";
import { formatDate, ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { settlementTotals, payableCompensation } from "@/lib/settlements";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manager" };

export default async function AdminManagerPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { id } = await params;

  const manager = await queryOne<{
    id: string; full_name: string; email: string; phone: string | null; status: string; created_at: string;
    manager_ref: string | null; business_name: string | null; national_id_reference: string | null;
    verification_status: string; verification_notes: string | null;
    payout_method: string | null; payout_account_name: string | null; payout_account_number: string | null;
    payout_bank: string | null;
  }>(
    `select u.id, u.full_name, u.email, u.phone, u.status, u.created_at, hm.manager_ref, hm.business_name,
            hm.national_id_reference, hm.verification_status, hm.verification_notes,
            hm.payout_method, hm.payout_account_name, hm.payout_account_number, hm.payout_bank
       from users u left join hostel_managers hm on hm.user_id = u.id
      where u.id = $1 and u.role = 'manager'`,
    [id],
  );
  if (!manager) notFound();

  const hostels = await query<{ id: string; name: string; area: string; status: string; rooms: string; available: string }>(
    `select h.id, h.name, h.area, h.status,
            coalesce((select sum(rc.total_rooms) from room_categories rc where rc.hostel_id = h.id),0)::text as rooms,
            coalesce((select sum(rc.available_rooms) from room_categories rc where rc.hostel_id = h.id),0)::text as available
       from hostels h where h.manager_id = $1 order by h.created_at desc`,
    [manager.id],
  );
  const [totals, compensation] = isAdmin
    ? await Promise.all([settlementTotals(manager.id), payableCompensation(manager.id)])
    : [null, 0];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/managers", label: "Managers" }, { label: manager.full_name }]} />
      <PageHeader
        eyebrow={manager.manager_ref ?? "Manager"}
        title={manager.full_name}
        description={`${manager.email} · ${manager.phone ?? "no phone"} · joined ${formatDate(manager.created_at)}`}
        actions={<Badge status={manager.status} label={manager.status} />}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>Business details</h2>
            <div className="mt-3">
              <DefinitionList
                items={[
                  { label: "Business name", value: manager.business_name ?? "Not given" },
                  { label: "Identity verification", value: `${manager.verification_status}${manager.verification_notes ? ` — ${manager.verification_notes}` : ""}` },
                  { label: "ID reference", value: manager.national_id_reference ?? "Not recorded" },
                  { label: "Payout method", value: manager.payout_method ?? "Not given" },
                  { label: "Payout account", value: manager.payout_account_number ? `${manager.payout_account_name ?? ""} · ${manager.payout_account_number} · ${manager.payout_bank ?? ""}` : "Not given" },
                ]}
              />
            </div>
            <p className="mt-2 text-[11px] text-ink-500">
              Payout details are used by finance only. If they are missing, contact the manager before the first settlement.
            </p>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>Hostels ({hostels.length})</h2>
            {hostels.length === 0 ? (
              <p className="mt-2 text-sm text-ink-500">No hostels yet.</p>
            ) : (
              <table className={`${ui.table} mt-2`}>
                <tbody>
                  {hostels.map((hostel) => (
                    <tr key={hostel.id}>
                      <td className={ui.td}><Link href={`/admin/hostels/${hostel.id}`} className="font-medium text-flame-700 hover:underline">{hostel.name}</Link><span className="block text-[11px] text-ink-500">{hostel.area}</span></td>
                      <td className={ui.td}>{hostel.available} / {hostel.rooms} rooms free</td>
                      <td className={ui.td}><Badge status={hostel.status} label={hostel.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          {isAdmin && totals && (
            <section className={ui.card}>
              <h2 className={ui.h3}>Money</h2>
              <dl className="mt-2 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-ink-500">Accommodation net</dt><dd>{formatMoney(totals.net)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">Already settled</dt><dd>{formatMoney(totals.settledNet)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">Awaiting settlement</dt><dd>{formatMoney(totals.pendingNet)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">Reservation compensation</dt><dd>{formatMoney(compensation)}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/admin/settlements" className={ui.btnSmall}>Settlements</Link>
                <Link href="/admin/bookings" className={ui.btnSmall}>Bookings</Link>
              </div>
            </section>
          )}
          {isAdmin ? (
            <AccountAction userId={manager.id} status={manager.status} role="manager" />
          ) : (
            <section className={ui.card}>
              <h2 className={ui.h3}>Account actions</h2>
              <p className={`${ui.body} mt-1`}>Only administrators can suspend manager accounts.</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
