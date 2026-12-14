import "server-only";
import { query, queryOne, transaction } from "./db";
import { nextReference } from "./references";
import { notify } from "./notifications";
import { activeProvider, providerConfigured } from "./payments";

/**
 * Refunds.
 *
 * A refund is created by an administrator, approved by an administrator and
 * processed through the payment provider. Nothing is refunded automatically and
 * no refund is reported as complete until the provider accepts it.
 *
 * Sandbox refunds (local development only) are recorded with a sandbox
 * reference so the ledger stays consistent during testing.
 */

export type RefundResult =
  | { ok: true; refund_id: string; refund_ref: string; status: string }
  | { ok: false; error: string };

export async function createAndProcessRefund(input: {
  adminId: string;
  paymentId: string;
  reservationId?: string | null;
  bookingId?: string | null;
  amountMinor?: number;
  reason: string;
}): Promise<RefundResult> {
  if (input.reason.trim().length < 10) {
    return { ok: false, error: "Record the reason for the refund." };
  }

  const payment = await queryOne<{
    id: string;
    status: string;
    amount_minor: string;
    provider: string;
    provider_reference: string | null;
    transaction_ref: string;
    student_id: string;
    is_demo: boolean;
  }>(
    `select p.id, p.status, p.amount_minor::text, p.provider, p.provider_reference, p.transaction_ref, p.student_id,
            exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.id = p.booking_id and h.is_demo)
            or exists (select 1 from reservations r join hostels h on h.id = r.hostel_id where r.id = p.reservation_id and h.is_demo) as is_demo
       from payments p where p.id = $1`,
    [input.paymentId],
  );
  if (!payment) return { ok: false, error: "Payment not found." };
  if (payment.provider === "demo" || payment.is_demo) {
    return { ok: false, error: "Presentation-only demo checkouts are not payments and cannot be refunded." };
  }
  if (payment.status !== "paid") return { ok: false, error: "Only a paid transaction can be refunded." };

  const already = await queryOne<{ total: string }>(
    "select coalesce(sum(amount_minor),0)::text as total from refunds where payment_id = $1 and status in ('requested','approved','processing','completed')",
    [payment.id],
  );
  const remaining = Number(payment.amount_minor) - Number(already?.total ?? 0);
  const amountMinor = input.amountMinor ?? remaining;
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    return { ok: false, error: "There is no refundable balance on this transaction." };
  }
  if (amountMinor > remaining) {
    return { ok: false, error: "The refund cannot exceed the unrefunded amount paid." };
  }

  const provider = activeProvider();
  if (provider === "paystack" && !providerConfigured()) {
    return {
      ok: false,
      error:
        "Paystack is not configured on this deployment, so a refund cannot be processed. Add PAYSTACK_SECRET_KEY before issuing refunds.",
    };
  }
  if (provider === "paystack" && !payment.provider_reference) {
    return { ok: false, error: "This payment has no provider reference, so it cannot be refunded." };
  }

  const refundId = await transaction(async (tx) => {
    const ref = await nextReference(tx, "refund");
    const inserted = await tx.query<{ id: string }>(
      `insert into refunds (refund_ref, payment_id, reservation_id, booking_id, amount_minor, reason,
                            status, requested_by, approved_by)
       values ($1,$2,$3,$4,$5,$6,'approved',$7,$7) returning id`,
      [
        ref,
        payment.id,
        input.reservationId ?? null,
        input.bookingId ?? null,
        amountMinor,
        input.reason.trim().slice(0, 600),
        input.adminId,
      ],
    );
    return inserted.rows[0].id;
  });

  const outcome = await processProviderRefund(payment.provider, payment.provider_reference, amountMinor);

  if (!outcome.ok) {
    await query("update refunds set status = 'approved', updated_at = now() where id = $1", [refundId]);
    return { ok: false, error: outcome.error };
  }

  const final = await transaction(async (tx) => {
    const refund = await tx.query<{ refund_ref: string; amount_minor: string; status: string }>(
      "select refund_ref, amount_minor::text, status from refunds where id = $1 for update",
      [refundId],
    );
    const row = refund.rows[0];
    if (!row || row.status === "completed") return null;

    await tx.query(
      `update refunds set status = 'completed', provider_reference = $2, completed_at = now(), updated_at = now()
        where id = $1`,
      [refundId, outcome.providerReference],
    );

    const refunded = await tx.query<{ total: string }>(
      "select coalesce(sum(amount_minor),0)::text as total from refunds where payment_id = $1 and status = 'completed'",
      [payment.id],
    );
    const fullyRefunded = Number(refunded.rows[0]?.total ?? 0) >= Number(payment.amount_minor);
    await tx.query(
      "update payments set status = $2, updated_at = now() where id = $1",
      [payment.id, fullyRefunded ? "refunded" : "partially_refunded"],
    );

    if (input.reservationId) {
      if (fullyRefunded) {
        await tx.query(
          "update reservations set status = 'refunded', compensation_status = 'void', updated_at = now() where id = $1 and status not in ('expired')",
          [input.reservationId],
        );
      }
    }
    if (input.bookingId && fullyRefunded) {
      await tx.query("update bookings set status = 'refunded', updated_at = now() where id = $1", [input.bookingId]);
    }

    const ledgerRef = await nextReference(tx, "ledger");
    await tx.query(
      `insert into ledger_entries (entry_ref, category, direction, amount_minor, student_id, reservation_id,
                                   booking_id, payment_id, description)
       values ($1,'refund','debit',$2,$3,$4,$5,$6,$7)`,
      [
        ledgerRef,
        amountMinor,
        payment.student_id,
        input.reservationId ?? null,
        input.bookingId ?? null,
        payment.id,
        `Refund ${row.refund_ref} for ${payment.transaction_ref}`,
      ],
    );

    await notify(
      {
        userId: payment.student_id,
        type: "refund_completed",
        title: "Your refund has been processed",
        body: `GH₵${(amountMinor / 100).toFixed(2)} has been refunded for transaction ${payment.transaction_ref}. Your bank or mobile money provider may take a few days to show it.`,
        link: "/student/transactions",
      },
      tx,
    );

    return { refundRef: row.refund_ref };
  });

  if (!final) return { ok: false, error: "The refund was already completed." };
  return { ok: true, refund_id: refundId, refund_ref: final.refundRef, status: "completed" };
}

async function processProviderRefund(
  provider: string,
  providerReference: string | null,
  amountMinor: number,
): Promise<{ ok: true; providerReference: string } | { ok: false; error: string }> {
  if (provider === "sandbox") {
    return { ok: true, providerReference: `SBX-REFUND-${Date.now()}` };
  }
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) return { ok: false, error: "Paystack is not configured." };
  try {
    const response = await fetch(`${process.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co"}/refund`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transaction: providerReference, amount: amountMinor }),
    });
    const body = (await response.json().catch(() => null)) as {
      status?: boolean;
      message?: string;
      data?: { id?: number; status?: string; reference?: string };
    } | null;
    if (!response.ok || !body?.status) {
      return { ok: false, error: body?.message ?? "The payment provider rejected the refund." };
    }
    return {
      ok: true,
      providerReference: body.data?.reference ?? String(body.data?.id ?? `PS-${Date.now()}`),
    };
  } catch {
    return { ok: false, error: "The payment provider could not be reached. The refund was not processed." };
  }
}
