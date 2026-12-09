import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ambassadorProfile, ambassadorStats } from "@/lib/ambassadors";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDate, ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function AmbassadorOverview() {
  const user = await requireUser(["ambassador"]);
  const profile = await ambassadorProfile(user.id);
  if (!profile) {
    return (
      <EmptyState
        title="Ambassador profile not found"
        description="Your account is marked as an ambassador but no ambassador record exists. Contact platform support."
      />
    );
  }
  const stats = await ambassadorStats(user.id);
  const shareLink = `/register?ref=${encodeURIComponent(profile.referral_code)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ambassador"
        title={`Hello, ${profile.full_name.split(" ")[0]}`}
        description={`${profile.university_name ?? "University"} · ambassador since ${formatDate(profile.created_at)}`}
        actions={<Link href="/ambassador/toolkit" className={ui.btn}>Share your link</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students referred" value={String(stats.referrals)} />
        <Stat label="Completed bookings" value={String(stats.completed_bookings)} />
        <Stat label="Pending commission" value={formatMoney(stats.pending_commission_minor)} />
        <Stat label="Paid to you" value={formatMoney(stats.paid_commission_minor)} />
      </div>

      <section className={`${ui.card} bg-paper`}>
        <h2 className={ui.h3}>Your ambassador ID</h2>
        <p className="mt-2 font-mono text-lg tracking-wide text-ink-950">{profile.ambassador_ref}</p>
        <p className={`${ui.body} mt-1`}>
          This is also your referral code. Students who register with it are linked to you; when one of their stays is
          completed, you earn {formatMoney(Number(profile.commission_rate_minor))}. Sign-ups alone earn nothing.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={shareLink} className={ui.btnSecondary}>Open registration with your code</Link>
          <Link href="/ambassador/referrals" className={ui.btnSecondary}>See referrals</Link>
        </div>
      </section>

      <section className={ui.card}>
        <h2 className={ui.h3}>How the programme works</h2>
        <ol className="mt-2 space-y-1.5 text-sm text-ink-700">
          <li>1. An administrator invites you and issues a unique code such as {profile.ambassador_ref}.</li>
          <li>2. You share your link with students at {profile.university_name ?? "your university"}.</li>
          <li>3. A student registers with your link. The account is linked to you once.</li>
          <li>4. When that student&apos;s paid hostel stay is completed, a commission is recorded.</li>
          <li>5. Platform finance approves and pays commissions in the next payout cycle.</li>
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={ui.cardTight}>
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-ink-950">{value}</p>
    </div>
  );
}
