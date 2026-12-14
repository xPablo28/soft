import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { DemoCheckout } from "@/components/DemoCheckout";
import { formatMoney } from "@/lib/money";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo checkout", robots: { index: false, follow: false } };

export default async function DemoCheckoutPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const user = await requireUser(["student"]);
  const { paymentId } = await params;
  const payment = await queryOne<{
    id: string;
    transaction_ref: string;
    amount_minor: string;
    status: string;
    purpose: string;
    provider: string;
    student_id: string;
    booking_id: string | null;
    reservation_id: string | null;
    hostel_name: string | null;
  }>(
    `select p.id, p.transaction_ref, p.amount_minor::text, p.status, p.purpose, p.provider,
            p.student_id, p.booking_id, p.reservation_id, h.name as hostel_name
       from payments p
       left join bookings b on b.id = p.booking_id
       left join reservations r on r.id = p.reservation_id
       left join hostels h on h.id = coalesce(b.hostel_id, r.hostel_id)
      where p.id = $1 and p.student_id = $2 and p.provider = 'demo'`,
    [paymentId, user.id],
  );
  if (!payment) notFound();

  const supportedStatus = ["initialized", "demo", "failed"].includes(payment.status);
  if (!supportedStatus) notFound();
  const target = payment.purpose === "reservation" && payment.reservation_id
    ? `/student/reservations/${payment.reservation_id}`
    : payment.booking_id
      ? `/student/bookings/${payment.booking_id}`
      : "/student";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-12">
      <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
        <strong>PRESENTATION DEMO — NO MONEY.</strong> This is a simulated checkout for sample inventory. It never
        connects to Paystack, never charges an account, and does not create a real accommodation agreement or manager payout.
      </div>
      <div className="mt-3 border border-line bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Simulated checkout</p>
        <h1 className="mt-1 text-xl font-semibold text-ink-950">{formatMoney(Number(payment.amount_minor))}</h1>
        <p className="mt-1 text-sm text-ink-600">
          {payment.purpose === "reservation" ? "Sample reservation fee" : "Sample accommodation price"}
          {payment.hostel_name ? ` · ${payment.hostel_name}` : ""} ·{" "}
          <span className="font-mono text-xs">{payment.transaction_ref}</span>
        </p>
        <p className="mt-3 text-xs text-ink-500">State: {payment.status === "demo" ? "Demo completed — not paid" : payment.status}</p>
        <div className="mt-5">
          <DemoCheckout paymentId={payment.id} available={payment.status === "initialized"} />
        </div>
        {payment.status !== "initialized" && (
          <Link href={target} className={`${ui.btnSecondary} mt-3 w-full`}>
            View demo record
          </Link>
        )}
      </div>
    </div>
  );
}
