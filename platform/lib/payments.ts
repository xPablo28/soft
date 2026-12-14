/**
 * Payment integration.
 *
 * Providers
 *   paystack  Real Paystack integration: initialize, server-side verify,
 *             signed webhooks, refunds. Requires PAYSTACK_SECRET_KEY.
 *   sandbox   Local end-to-end testing only. Enabled with PAYMENTS_SANDBOX=1 and
 *             refused in production. It simulates a provider so the booking and
 *             reservation flows can be tested without live credentials.
 *
 * A payment is never marked successful from the browser. The only two paths to
 * `paid` are:
 *   1. GET /api/payments/verify -> server calls the provider's verify endpoint
 *   2. POST /api/payments/webhook/paystack -> HMAC-SHA512 signature check
 * Both funnel into finalisePayment(), which is idempotent.
 */
import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { query, queryOne, transaction } from "./db";
import { nextReference } from "./references";
import { notify } from "./notifications";

export type Provider = "paystack" | "sandbox" | "demo";

export function activeProvider(): Provider {
  if (process.env.PAYSTACK_SECRET_KEY?.trim()) return "paystack";
  if (process.env.PAYMENTS_SANDBOX === "1" && process.env.NODE_ENV !== "production") return "sandbox";
  return "paystack";
}

export function providerConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
}

function paystackBase(): string {
  return process.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
}

type InitializeResult = {
  paymentId: string;
  transactionRef: string;
  authorizationUrl: string;
  providerReference: string | null;
};

/**
 * Create a pending payment row and initialize it with the provider.
 * `amountMinor` is never taken from the browser: callers pass the amount that
 * was computed from the database (package price or room price).
 */
export async function initializePayment(input: {
  purpose: "reservation" | "booking" | "extension";
  studentId: string;
  amountMinor: number;
  email: string;
  reservationId?: string | null;
  bookingId?: string | null;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
  /** Explicit per-listing no-money simulation; never inferred from global config. */
  demo?: boolean;
}): Promise<InitializeResult> {
  const provider: Provider = input.demo ? "demo" : activeProvider();

  const created = await transaction(async (tx) => {
    const ref = await nextReference(tx, "transaction");
    const inserted = await tx.query<{ id: string }>(
      `insert into payments (transaction_ref, provider, purpose, student_id, amount_minor,
                             reservation_id, booking_id, status, metadata)
       values ($1, $2, $3, $4, $5, $6, $7, 'pending', $8) returning id`,
      [
        ref,
        provider,
        input.purpose,
        input.studentId,
        input.amountMinor,
        input.reservationId ?? null,
        input.bookingId ?? null,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return { id: inserted.rows[0].id, ref };
  });

  if (provider === "demo") {
    if (input.purpose === "extension") {
      throw new Error("Demo reservations cannot be extended with a payment simulation.");
    }
    const demoRef = `DEMO-${created.ref}`;
    const authorizationUrl = `/pay/demo/${created.id}`;
    await query(
      `update payments set status = 'initialized', provider_reference = $2,
              authorization_url = $3, updated_at = now()
        where id = $1`,
      [created.id, demoRef, authorizationUrl],
    );
    return {
      paymentId: created.id,
      transactionRef: created.ref,
      authorizationUrl,
      providerReference: demoRef,
    };
  }

  if (provider === "sandbox") {
    const fakeRef = `SBX-${randomBytes(6).toString("hex").toUpperCase()}`;
    await query(
      `update payments
          set status = 'initialized', provider_reference = $2, provider_access_code = $3,
              authorization_url = $4, updated_at = now()
        where id = $1`,
      [created.id, fakeRef, `sbx_${created.id.slice(0, 8)}`, `/pay/sandbox/${created.id}`],
    );
    return {
      paymentId: created.id,
      transactionRef: created.ref,
      authorizationUrl: `/pay/sandbox/${created.id}`,
      providerReference: fakeRef,
    };
  }

  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error("Paystack is not configured. Set PAYSTACK_SECRET_KEY.");

  const response = await fetch(`${paystackBase()}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountMinor,
      currency: "GHS",
      reference: created.ref,
      callback_url: input.callbackUrl,
      channels: ["card", "mobile_money", "bank", "bank_transfer", "ussd"],
      metadata: { ...(input.metadata ?? {}), purpose: input.purpose, payment_id: created.id },
    }),
  });

  const body = (await response.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: { authorization_url: string; access_code: string; reference: string };
  } | null;

  if (!response.ok || !body?.status || !body.data) {
    await query(
      "update payments set status = 'failed', failure_reason = $2, updated_at = now() where id = $1",
      [created.id, body?.message ?? `Provider responded ${response.status}`],
    );
    throw new Error(body?.message ?? "The payment provider could not be reached. Please try again.");
  }

  await query(
    `update payments set status = 'initialized', provider_reference = $2, provider_access_code = $3,
            authorization_url = $4, updated_at = now()
      where id = $1`,
    [created.id, body.data.reference, body.data.access_code, body.data.authorization_url],
  );

  return {
    paymentId: created.id,
    transactionRef: created.ref,
    authorizationUrl: body.data.authorization_url,
    providerReference: body.data.reference,
  };
}

export type VerifiedPayment = {
  status: "paid" | "failed" | "pending";
  amountMinor: number;
  providerReference: string;
  channel: string | null;
  paidAt: string | null;
  raw: unknown;
};

/** Ask the provider (server to server) about a transaction. */
export async function verifyWithProvider(
  provider: Provider,
  providerReference: string,
): Promise<VerifiedPayment> {
  if (provider === "sandbox") {
    // The sandbox "checkout" is the client confirming the outcome; in a real
    // deployment the provider is the only party that can report a success. The
    // verification step itself stays server-side: the provider reference must
    // exist, the amount comes from the payment row, and finalisation still runs
    // through finalisePayment (idempotent, one confirmation per payment).
    const row = await queryOne<{ status: string; amount_minor: string; provider_reference: string }>(
      "select status, amount_minor, provider_reference from payments where provider_reference = $1 and provider = 'sandbox'",
      [providerReference],
    );
    if (!row) return { status: "pending", amountMinor: 0, providerReference, channel: "sandbox", paidAt: null, raw: { sandbox: true } };
    if (row.status === "paid") {
      return {
        status: "paid",
        amountMinor: Number(row.amount_minor),
        providerReference,
        channel: "sandbox",
        paidAt: new Date().toISOString(),
        raw: { sandbox: true, already: true },
      };
    }
    if (row.status === "failed") {
      return { status: "failed", amountMinor: Number(row.amount_minor), providerReference, channel: "sandbox", paidAt: null, raw: { sandbox: true } };
    }
    // Do not write here: finalisePayment owns the paid transition, and it
    // treats an already-paid row as finalised (skipping fulfilment). Reporting
    // the verified outcome is this function's only job.
    return {
      status: "paid",
      amountMinor: Number(row.amount_minor),
      providerReference,
      channel: "sandbox",
      paidAt: new Date().toISOString(),
      raw: { sandbox: true },
    };
  }

  if (provider === "demo") {
    throw new Error("Presentation demo checkouts cannot be verified as real payments.");
  }

  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error("Paystack is not configured.");
  const response = await fetch(`${paystackBase()}/transaction/verify/${encodeURIComponent(providerReference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as {
    status?: boolean;
    data?: { status: string; amount: number; channel: string; paid_at: string | null; reference: string };
  } | null;
  if (!response.ok || !body?.data) throw new Error("The provider could not verify this payment.");
  return {
    status: body.data.status === "success" ? "paid" : body.data.status === "failed" ? "failed" : "pending",
    amountMinor: body.data.amount,
    providerReference: body.data.reference,
    channel: body.data.channel ?? null,
    paidAt: body.data.paid_at ?? null,
    raw: body,
  };
}

export function verifyPaystackSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Mark a payment as paid and run the fulfilment it belongs to, exactly once.
 * Returns `applied: false` when the payment was already finalised, which makes
 * webhook retries and repeated verifications harmless.
 */
export async function finalisePayment(
  paymentId: string,
  verified: VerifiedPayment,
  options: { event?: string; payload?: unknown; signatureValid?: boolean } = {},
): Promise<{ applied: boolean }> {
  const outcome = await transaction(async (tx) => {
    const payment = await tx.query<{
      id: string;
      status: string;
      amount_minor: string;
      purpose: string;
      student_id: string;
      reservation_id: string | null;
      booking_id: string | null;
      provider: string;
      provider_reference: string | null;
    }>(
      `select id, status, amount_minor, purpose, student_id, reservation_id, booking_id, provider, provider_reference
         from payments where id = $1 for update`,
      [paymentId],
    );
    const row = payment.rows[0];
    if (!row) throw new Error("Payment not found.");
    if (row.provider === "demo") throw new Error("A simulated demo checkout cannot be settled as a real payment.");

    await tx.query(
      `insert into payment_events (payment_id, provider, event_type, provider_reference, payload, signature_valid, processed)
       values ($1, (select provider from payments where id = $1), $2, $3, $4, $5, true)`,
      [
        row.id,
        options.event ?? "verify",
        verified.providerReference,
        JSON.stringify(options.payload ?? {}),
        options.signatureValid ?? true,
      ],
    );

    if (Number(verified.amountMinor) !== Number(row.amount_minor)) {
      await tx.query(
        `update payments set status = 'failed', failure_reason = 'Amount mismatch', updated_at = now() where id = $1`,
        [row.id],
      );
      return { applied: false, reason: "amount_mismatch" as const, row };
    }

    if (row.status === "paid") return { applied: false, reason: "already_paid" as const, row };

    if (verified.status !== "paid") {
      await tx.query(
        `update payments set status = 'failed', failure_reason = $2, updated_at = now() where id = $1`,
        [row.id, verified.status],
      );
      return { applied: false, reason: "not_paid" as const, row };
    }

    await tx.query(
      `update payments set status = 'paid', paid_at = coalesce($2::timestamptz, now()),
              verified_at = now(), channel = $3, updated_at = now()
        where id = $1`,
      [row.id, verified.paidAt, verified.channel],
    );

    return { applied: true, reason: "paid" as const, row };
  });

  if (outcome.applied) {
    const { fulfilPaidPayment } = await import("./fulfilment");
    await fulfilPaidPayment(outcome.row.id);
  } else if (outcome.reason === "not_paid" || outcome.reason === "amount_mismatch") {
    const { abandonPendingPayment } = await import("./fulfilment");
    await abandonPendingPayment(outcome.row.id);
  }

  return { applied: outcome.applied };
}

/**
 * Complete an authenticated, listing-scoped demo checkout. This never marks a
 * payment `paid` and never invokes the financial ledger or a real provider.
 */
export async function settleDemoCheckout(
  paymentId: string,
  studentId: string,
  outcome: "success" | "failed",
): Promise<{ redirect: string; status: "demo" | "failed" }> {
  const result = await transaction(async (tx) => {
    const selected = await tx.query<{
      id: string;
      status: string;
      provider: string;
      purpose: "reservation" | "booking" | "extension";
      student_id: string;
      reservation_id: string | null;
      booking_id: string | null;
      provider_reference: string | null;
    }>(
      `select id, status, provider, purpose, student_id, reservation_id, booking_id, provider_reference
         from payments where id = $1 for update`,
      [paymentId],
    );
    const payment = selected.rows[0];
    if (!payment || payment.student_id !== studentId || payment.provider !== "demo") {
      throw new Error("Demo checkout not found.");
    }
    const redirect = payment.purpose === "reservation" && payment.reservation_id
      ? `/student/reservations/${payment.reservation_id}`
      : payment.booking_id
        ? `/student/bookings/${payment.booking_id}`
        : "/student";

    if (payment.status === "demo") return { redirect, status: "demo" as const, abandon: false };
    if (payment.status === "failed") return { redirect, status: "failed" as const, abandon: true };
    if (payment.status !== "initialized") throw new Error("This demo checkout is no longer available.");

    if (outcome === "failed") {
      await tx.query(
        `update payments set status = 'failed', failure_reason = 'Demo checkout cancelled', channel = 'demo', updated_at = now()
          where id = $1`,
        [payment.id],
      );
      await tx.query(
        `insert into payment_events (payment_id, provider, event_type, provider_reference, payload,
                                     signature_valid, processed, note)
         values ($1, 'demo', 'checkout.cancelled', $2, $3, false, true,
                 'Presentation simulation cancelled; no funds were collected.')`,
        [payment.id, payment.provider_reference, JSON.stringify({ demo: true, outcome })],
      );
      return { redirect, status: "failed" as const, abandon: true };
    }

    const { fulfilDemoPayment } = await import("./fulfilment");
    await fulfilDemoPayment(tx, payment);
    await tx.query(
      `update payments set status = 'demo', channel = 'demo', paid_at = null, verified_at = null,
              failure_reason = null, updated_at = now()
        where id = $1`,
      [payment.id],
    );
    await tx.query(
      `insert into payment_events (payment_id, provider, event_type, provider_reference, payload,
                                   signature_valid, processed, note)
       values ($1, 'demo', 'checkout.simulated', $2, $3, false, true,
               'Presentation simulation only; no funds were collected and no real payment was verified.')`,
      [payment.id, payment.provider_reference, JSON.stringify({ demo: true, outcome })],
    );
    return { redirect, status: "demo" as const, abandon: false };
  });

  if (result.abandon) {
    const { abandonPendingPayment } = await import("./fulfilment");
    await abandonPendingPayment(paymentId);
  }
  return { redirect: result.redirect, status: result.status };
}

/** Payments are individualised; this helper keeps controllers short. */
export async function paymentForStudent(paymentId: string, studentId: string) {
  return queryOne<{
    id: string;
    transaction_ref: string;
    status: string;
    amount_minor: string;
    purpose: string;
    authorization_url: string | null;
    provider: Provider;
  }>(
    "select id, transaction_ref, status, amount_minor, purpose, authorization_url, provider from payments where id = $1 and student_id = $2",
    [paymentId, studentId],
  );
}

export async function notifyPaymentReceived(userId: string, title: string, body: string, link: string) {
  await notify({ userId, type: "payment", title, body, link });
}
