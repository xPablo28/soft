import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { InviteAmbassadorForm } from "@/components/InviteAmbassadorForm";
import { AmbassadorCommissionActions } from "@/components/AmbassadorCommissionActions";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { getAmbassadorRateMinor } from "@/lib/settings";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ambassadors" };

export default async function AdminAmbassadorsPage() {
  await requireAdmin();
  const [ambassadors, universities, rate, commissions] = await Promise.all([
    query<{
      user_id: string; ambassador_ref: string; referral_code: string; status: string; full_name: string;
      email: string; university_name: string | null; created_at: string; referrals: string;
      completed: string; pending_minor: string; paid_minor: string;
    }>(
      `select a.user_id, a.ambassador_ref, a.referral_code, a.status, u.full_name, u.email,
              uni.name as university_name, a.created_at,
              (select count(*) from referrals r where r.ambassador_id = a.user_id)::text as referrals,
              (select count(*) from ambassador_commissions ac join bookings b on b.id = ac.booking_id
                join hostels h on h.id = b.hostel_id where ac.ambassador_id = a.user_id
                  and h.is_demo = false and ac.status <> 'void')::text as completed,
              coalesce((select sum(ac.amount_minor) from ambassador_commissions ac join bookings b on b.id = ac.booking_id
                join hostels h on h.id = b.hostel_id where ac.ambassador_id = a.user_id
                  and h.is_demo = false and ac.status in ('pending','approved')),0)::text as pending_minor,
              coalesce((select sum(ac.amount_minor) from ambassador_commissions ac join bookings b on b.id = ac.booking_id
                join hostels h on h.id = b.hostel_id where ac.ambassador_id = a.user_id
                  and h.is_demo = false and ac.status = 'paid'),0)::text as paid_minor
         from ambassadors a
         join users u on u.id = a.user_id
         left join universities uni on uni.id = a.university_id
        order by a.created_at desc`,
    ),
    query<{ id: string; name: string; short_name: string }>(
      "select id, name, short_name from universities where is_active order by name",
    ),
    getAmbassadorRateMinor(),
    query<{
      id: string; commission_ref: string; amount_minor: string; status: string; created_at: string;
      ambassador_ref: string; ambassador_name: string; booking_ref: string; hostel_name: string; student_name: string;
    }>(
      `select ac.id, ac.commission_ref, ac.amount_minor::text, ac.status, ac.created_at,
              a.ambassador_ref, u.full_name as ambassador_name, b.booking_ref, h.name as hostel_name, su.full_name as student_name
         from ambassador_commissions ac
         join ambassadors a on a.user_id = ac.ambassador_id
         join users u on u.id = ac.ambassador_id
         join bookings b on b.id = ac.booking_id
         join hostels h on h.id = b.hostel_id
         join users su on su.id = b.student_id
        where h.is_demo = false
        order by case when ac.status = 'pending' then 0 else 1 end, ac.created_at desc
        limit 100`,
    ),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Programme"
        title="Ambassadors"
        description={`Ambassadors are invited by an administrator and receive a unique ID such as AMB-ATU-001. They earn ${formatMoney(rate)} for each completed, paid booking by a student they referred. Nothing is paid for a sign-up.`}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className={ui.card}>
          <h2 className={ui.h2}>Ambassadors</h2>
          {ambassadors.length === 0 ? (
            <EmptyState title="No ambassadors yet" description="Invite a student leader using the form on this page." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th className={ui.th}>Ambassador</th>
                    <th className={ui.th}>University</th>
                    <th className={ui.th}>Referrals</th>
                    <th className={ui.th}>Completed</th>
                    <th className={ui.th}>Pending</th>
                    <th className={ui.th}>Paid</th>
                    <th className={ui.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ambassadors.map((ambassador) => (
                    <tr key={ambassador.user_id}>
                      <td className={ui.td}>
                        <span className="font-medium text-ink-950">{ambassador.full_name}</span>
                        <span className="block font-mono text-[11px] text-flame-800">{ambassador.ambassador_ref}</span>
                        <span className="block text-[11px] text-ink-500">{ambassador.email}</span>
                      </td>
                      <td className={ui.td}>{ambassador.university_name ?? "—"}</td>
                      <td className={ui.td}>{ambassador.referrals}</td>
                      <td className={ui.td}>{ambassador.completed}</td>
                      <td className={ui.td}>{formatMoney(Number(ambassador.pending_minor))}</td>
                      <td className={ui.td}>{formatMoney(Number(ambassador.paid_minor))}</td>
                      <td className={ui.td}><Badge status={ambassador.status} label={ambassador.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside>
          <InviteAmbassadorForm universities={universities} rateMinor={rate} />
        </aside>
      </div>

      <section className={ui.card}>
        <h2 className={ui.h2}>Commissions</h2>
        <p className={`${ui.body} mt-1`}>
          A commission is created automatically when a referred student&apos;s stay is completed. Approve it here, then
          mark it paid with the transfer reference. Void it if the stay is refunded or the referral is fraudulent.
        </p>
        {commissions.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">No commissions yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={ui.th}>Commission</th>
                  <th className={ui.th}>Ambassador</th>
                  <th className={ui.th}>Booking</th>
                  <th className={ui.th}>Amount</th>
                  <th className={ui.th}>Status</th>
                  <th className={ui.th}>Recorded</th>
                  <th className={ui.th}></th>
                </tr>
              </thead>
              <tbody>
                {commissions.map((commission) => (
                  <tr key={commission.id}>
                    <td className={ui.td}><span className="font-mono text-xs">{commission.commission_ref}</span></td>
                    <td className={ui.td}>{commission.ambassador_name}<span className="block font-mono text-[11px] text-ink-500">{commission.ambassador_ref}</span></td>
                    <td className={ui.td}><span className="font-mono text-xs">{commission.booking_ref}</span><span className="block text-[11px] text-ink-500">{commission.hostel_name}</span></td>
                    <td className={ui.td}>{formatMoney(Number(commission.amount_minor))}</td>
                    <td className={ui.td}>{commission.status}</td>
                    <td className={ui.td}>{formatDate(commission.created_at)}</td>
                    <td className={ui.td}><AmbassadorCommissionActions commissionId={commission.id} status={commission.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
