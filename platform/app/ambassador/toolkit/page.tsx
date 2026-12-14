import { requireUser } from "@/lib/auth";
import { ambassadorProfile } from "@/lib/ambassadors";
import { PageHeader, EmptyState } from "@/components/ui";
import { CopyField } from "@/components/CopyField";
import { ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";
import { getAmbassadorRateMinor } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sharing toolkit" };

export default async function AmbassadorToolkitPage() {
  const user = await requireUser(["ambassador"]);
  const profile = await ambassadorProfile(user.id);
  if (!profile) return <EmptyState title="Ambassador profile not found" description="Contact platform support." />;
  const rate = await getAmbassadorRateMinor();
  const code = profile.referral_code;
  const path = `/register?ref=${encodeURIComponent(code)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Toolkit"
        title="Share your referral link"
        description={`You earn ${formatMoney(rate)} for each completed paid stay by a student who registered with your code.`}
      />
      <section className={`${ui.card} space-y-4`}>
        <div>
          <p className="label">Your referral code</p>
          <CopyField value={code} label="Referral code" />
        </div>
        <div>
          <p className="label">Registration path</p>
          <CopyField value={path} label="Referral link" />
          <p className="hint">
            Prefix with {process.env.NEXT_PUBLIC_APP_URL ?? "your site address"} when sharing. Students who already
            have an account cannot be referred retroactively.
          </p>
        </div>
      </section>

      <section className={ui.card}>
        <h2 className={ui.h3}>Suggested message</h2>
        <blockquote className="mt-2 border-l-2 border-flame-700 bg-paper px-4 py-3 text-sm leading-relaxed text-ink-700">
          Looking for student accommodation near campus? {`{brand name}`} lists verified hostels with real prices and
          photographs. Register with my link and you can book a room or reserve one in advance before you travel:{" "}
          {`{your full link}`}
        </blockquote>
        <p className="mt-2 text-xs text-ink-500">
          Only share with people you know. Spam, misleading claims or self-referral are grounds for removal from the
          programme and cancellation of unpaid commissions.
        </p>
      </section>

      <section className={ui.card}>
        <h2 className={ui.h3}>Programme rules</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
          <li>Commission is earned only when a referred student completes a paid hostel stay.</li>
          <li>Sign-ups alone never earn a commission.</li>
          <li>You cannot refer yourself or an account you control.</li>
          <li>A student can be attributed to only one ambassador, at registration.</li>
          <li>Cancelled, refunded or disputed stays do not earn.</li>
          <li>The commission amount is set by platform administrators and may change.</li>
        </ul>
      </section>
    </div>
  );
}
