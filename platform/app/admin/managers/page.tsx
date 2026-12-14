import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDate, ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Managers" };

export default async function AdminManagersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "admin";
  const { q } = await searchParams;
  const search = (q ?? "").trim();

  const managers = await query<{
    user_id: string; manager_ref: string | null; full_name: string; email: string; phone: string | null;
    status: string; business_name: string | null; created_at: string; hostels: string; approved: string;
    payout_minor: string;
  }>(
    `select u.id as user_id, hm.manager_ref, u.full_name, u.email, u.phone, u.status, hm.business_name,
            u.created_at,
            (select count(*) from hostels h where h.manager_id = u.id)::text as hostels,
            (select count(*) from hostels h where h.manager_id = u.id and h.status = 'approved')::text as approved,
            coalesce((select sum(b.manager_payout_minor) from bookings b
                       join hostels h on h.id = b.hostel_id
                      where h.manager_id = u.id and h.is_demo = false
                         and b.status in ('checked_in','completed')
                         and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))),0)::text as payout_minor
       from users u left join hostel_managers hm on hm.user_id = u.id
      where u.role = 'manager'
        and ($1::text = '' or u.full_name ilike '%' || $1 || '%' or u.email ilike '%' || $1 || '%')
      order by u.created_at desc limit 200`,
    [search],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accounts"
        title="Hostel managers"
        description="Managers who list hostels. Verification of a manager's identity and ownership documents happens outside the platform; note it in the hostel review."
      />
      <form className="flex items-end gap-2" action="/admin/managers">
        <div className="min-w-64 flex-1">
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={search} className={ui.input} placeholder="Name or email" />
        </div>
        <button type="submit" className={ui.btn}>Search</button>
      </form>

      {managers.length === 0 ? (
        <EmptyState title="No managers found" description="Managers register from the public site and then add their first hostel." />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Manager</th>
                <th className={ui.th}>Hostels</th>
                {isAdmin && <th className={ui.th}>Accommodation payable</th>}
                <th className={ui.th}>Joined</th>
                <th className={ui.th}>Account</th>
                <th className={ui.th}></th>
              </tr>
            </thead>
            <tbody>
              {managers.map((manager) => (
                <tr key={manager.user_id}>
                  <td className={ui.td}>
                    <span className="font-medium text-ink-950">{manager.full_name}</span>
                    <span className="block text-[11px] text-ink-500">{manager.email}</span>
                    <span className="block font-mono text-[11px] text-ink-400">{manager.manager_ref ?? "no reference"}</span>
                  </td>
                  <td className={ui.td}>{manager.hostels} total<br /><span className="text-xs text-ink-500">{manager.approved} approved</span></td>
                  {isAdmin && <td className={ui.td}>{formatMoney(Number(manager.payout_minor))}</td>}
                  <td className={ui.td}>{formatDate(manager.created_at)}</td>
                  <td className={ui.td}><Badge status={manager.status} label={manager.status} /></td>
                  <td className={ui.td}><Link href={`/admin/managers/${manager.user_id}`} className={ui.btnSmall}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isAdmin && <p className="text-xs text-ink-500">Accommodation payable is hidden from support accounts.</p>}
    </div>
  );
}
