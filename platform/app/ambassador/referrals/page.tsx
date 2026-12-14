import { requireUser } from "@/lib/auth";
import { ambassadorProfile, ambassadorReferrals } from "@/lib/ambassadors";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "My referrals" };

export default async function AmbassadorReferralsPage() {
  const user = await requireUser(["ambassador"]);
  const [profile, referrals] = await Promise.all([ambassadorProfile(user.id), ambassadorReferrals(user.id)]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Referrals"
        title="Students you invited"
        description="Only students who registered with your code appear here. Their contact details are private; you see their reference, sign-up date and booking activity."
      />
      {referrals.length === 0 ? (
        <EmptyState
          title="No referrals yet"
          description="Share your referral link with students. A referral is recorded when they create their account using your code."
          action={{ href: "/ambassador/toolkit", label: "Get your link" }}
        />
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className={ui.table}>
            <thead className="bg-paper">
              <tr>
                <th className={ui.th}>Student</th>
                <th className={ui.th}>Joined</th>
                <th className={ui.th}>Bookings</th>
                <th className={ui.th}>Completed stays</th>
                <th className={ui.th}>Commission</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((referral) => (
                <tr key={referral.id}>
                  <td className={ui.td}>
                    <span className="font-mono text-xs">{referral.student_ref ?? "—"}</span>
                    <span className="block text-[11px] text-ink-400">name hidden</span>
                  </td>
                  <td className={ui.td}>{formatDate(referral.signed_up_at)}</td>
                  <td className={ui.td}>{referral.bookings}</td>
                  <td className={ui.td}>{referral.completed_bookings}</td>
                  <td className={ui.td}>{formatMoney(Number(referral.commission_minor))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-ink-500">
        Reference code: <span className="font-mono">{profile?.referral_code}</span>
      </p>
    </div>
  );
}
