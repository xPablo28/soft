import Link from "next/link";
import { requireUser, dashboardPath } from "@/lib/auth";
import { NewThreadForm } from "@/components/NewThreadForm";
import { PageHeader } from "@/components/ui";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "New message", robots: { index: false, follow: false } };

export default async function NewThreadPage({
  searchParams,
}: {
  searchParams: Promise<{ booking?: string; reservation?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Communication"
        title="New conversation"
        description="Messages stay inside the platform so both sides have a record without exchanging phone numbers."
        actions={<Link href={dashboardPath(user.role)} className={ui.btnSecondary}>Cancel</Link>}
      />
      <div className="mt-6">
        <NewThreadForm bookingId={sp.booking ?? null} reservationId={sp.reservation ?? null} role={user.role} />
      </div>
    </div>
  );
}
