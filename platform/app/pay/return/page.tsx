import Link from "next/link";
import { queryOne } from "@/lib/db";
import { verifyWithProvider, finalisePayment } from "@/lib/payments";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";

/** Provider returns the student here after checkout. We verify server-side. */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const params = await searchParams;
  const reference = params.reference ?? params.trxref ?? "";

  const payment = reference
    ? await queryOne<{
        id: string;
        status: string;
        purpose: string;
        provider: string;
        provider_reference: string | null;
        transaction_ref: string;
        booking_id: string | null;
        reservation_id: string | null;
        amount_minor: string;
      }>(
        "select id, status, purpose, provider, provider_reference, transaction_ref, booking_id, reservation_id, amount_minor::text from payments where transaction_ref = $1",
        [reference],
      )
    : null;

  let status = payment?.status ?? "missing";
  let note = "";

  if (payment?.provider === "demo") {
    status = payment.status === "demo" ? "demo" : payment.status === "failed" ? "failed" : "pending";
    note = status === "demo"
      ? "Presentation simulation completed. No money was collected, and no real accommodation was booked."
      : "This presentation checkout has not been simulated yet. No money has been collected.";
  } else if (payment && payment.status !== "paid" && payment.provider_reference) {
    try {
      const verified = await verifyWithProvider(payment.provider as "paystack" | "sandbox", payment.provider_reference);
      await finalisePayment(payment.id, verified, { event: "return" });
      status = verified.status === "paid" ? "paid" : verified.status;
      if (verified.status !== "paid") {
        note = "The provider has not confirmed this payment. If money left your account, it usually settles within a few minutes and this page will update.";
      }
    } catch (error) {
      status = "unverified";
      note = `We could not reach the payment provider to confirm this payment: ${(error as Error).message}`;
    }
  }

  const paid = status === "paid";
  const target = paid
    ? payment?.purpose === "reservation" && payment.reservation_id
      ? `/student/reservations/${payment.reservation_id}`
      : payment?.booking_id
        ? `/student/bookings/${payment.booking_id}`
        : "/student"
    : payment?.purpose === "reservation" && payment.reservation_id
      ? `/student/reservations/${payment.reservation_id}`
      : payment?.booking_id
        ? `/student/bookings/${payment.booking_id}`
        : "/student";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-12">
      <div className={`${ui.card} border-t-4 ${paid ? "border-t-flame-600" : "border-t-amber-ink"}`}>
        <p className={ui.label}>
          {payment?.provider === "demo" ? "Presentation simulation — no payment" : paid ? "Payment confirmed" : "Payment not confirmed"}
        </p>
        <h1 className="mt-1 text-xl font-semibold text-ink-950">
          {payment?.provider === "demo"
            ? status === "demo" ? "Demo flow completed — no payment taken" : "Demo checkout not completed yet"
            : paid
              ? payment?.purpose === "reservation"
                ? "Your reservation fee is paid"
                : "Your accommodation is booked"
              : "We could not confirm this payment"}
        </h1>
        <p className={`${ui.body} mt-2`}>
          {payment?.provider === "demo"
            ? status === "demo"
              ? "This was a presentation simulation only. No money was collected, no real room was reserved and no accommodation is guaranteed."
              : "No money has been collected. You can return to the clearly labelled demo checkout to finish the simulation."
            : paid
              ? payment?.purpose === "reservation"
                ? "The hostel manager has been asked to confirm the room allocation. You will be notified when the reservation is confirmed."
                : "The hostel manager has been notified, and your room is marked as occupied. Your booking details and receipt are in your dashboard."
              : "Nothing has been confirmed. If you were charged, keep the transaction reference below and contact support; duplicate or failed payments are refundable."}
        </p>

        <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-500">Transaction reference</dt>
            <dd className="font-mono text-xs text-ink-900">{payment?.transaction_ref ?? reference ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-500">{payment?.provider === "demo" ? "Illustrative amount — not paid" : "Amount"}</dt>
            <dd className="text-ink-900">
              {payment ? `GH₵${(Number(payment.amount_minor) / 100).toFixed(2)}` : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-500">Status</dt>
            <dd className="text-ink-900">
              {payment?.provider === "demo"
                ? status === "demo" ? "Demo — not paid" : status === "failed" ? "Failed — not paid" : "Pending — not paid"
                : status}
            </dd>
          </div>
        </dl>

        {note && <p className="mt-3 text-xs leading-relaxed text-ink-500">{note}</p>}

        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={target} className={ui.btn}>
            {payment?.provider === "demo" ? "View demo record" : paid ? "Open in dashboard" : "View details"}
          </Link>
          {payment?.provider === "demo" && payment.status === "initialized" && (
            <Link href={`/pay/demo/${payment.id}`} className={ui.btnSecondary}>Return to demo checkout</Link>
          )}
          <Link href="/support" className={ui.btnSecondary}>
            Contact support
          </Link>
        </div>
      </div>
    </div>
  );
}
