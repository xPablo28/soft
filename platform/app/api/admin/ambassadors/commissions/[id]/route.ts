import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne, transaction } from "@/lib/db";
import { nextReference } from "@/lib/references";
import { notify } from "@/lib/notifications";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Approve, pay or void an ambassador commission. Administrator only. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await currentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : "";

  const commission = await queryOne<{
    id: string; ambassador_id: string; status: string; amount_minor: string; commission_ref: string; booking_id: string; hostel_is_demo: boolean;
  }>(
    `select ac.id, ac.ambassador_id, ac.status, ac.amount_minor::text, ac.commission_ref, ac.booking_id,
            h.is_demo as hostel_is_demo
       from ambassador_commissions ac
       join bookings b on b.id = ac.booking_id
       join hostels h on h.id = b.hostel_id
      where ac.id = $1`,
    [id],
  );
  if (!commission) return NextResponse.json({ error: "Commission not found." }, { status: 404 });
  if (commission.hostel_is_demo) {
    return NextResponse.json({ error: "Presentation-only bookings cannot create ambassador payouts." }, { status: 409 });
  }

  if (action === "approve") {
    if (commission.status !== "pending") {
      return NextResponse.json({ error: "Only a pending commission can be approved." }, { status: 409 });
    }
    await query("update ambassador_commissions set status = 'approved', approved_at = now(), approved_by = $2 where id = $1", [
      commission.id,
      admin.id,
    ]);
    await notify({
      userId: commission.ambassador_id,
      type: "commission_approved",
      title: "Commission approved",
      body: `Commission ${commission.commission_ref} for GH₵${(Number(commission.amount_minor) / 100).toFixed(2)} has been approved for the next payout cycle.`,
      link: "/ambassador/commissions",
    });
  } else if (action === "pay") {
    if (commission.status !== "approved") {
      return NextResponse.json({ error: "Approve the commission before marking it paid." }, { status: 409 });
    }
    if (reference.length < 4) return NextResponse.json({ error: "Record the transfer reference." }, { status: 400 });

    await transaction(async (tx) => {
      await tx.query(
        "update ambassador_commissions set status = 'paid', paid_at = now(), payment_reference = $2 where id = $1",
        [commission.id, reference],
      );
      const ledgerRef = await nextReference(tx, "ledger");
      const booking = await tx.query<{ student_id: string; hostel_id: string; manager_id: string }>(
        "select student_id, hostel_id, manager_id from bookings where id = $1",
        [commission.booking_id],
      );
      const row = booking.rows[0];
      await tx.query(
        `insert into ledger_entries (entry_ref, category, direction, amount_minor, ambassador_id, student_id,
                                     hostel_id, manager_id, booking_id, description)
         values ($1,'ambassador_commission','debit',$2,$3,$4,$5,$6,$7,$8)`,
        [
          ledgerRef,
          Number(commission.amount_minor),
          commission.ambassador_id,
          row?.student_id ?? null,
          row?.hostel_id ?? null,
          row?.manager_id ?? null,
          commission.booking_id,
          `Ambassador commission ${commission.commission_ref} paid · ${reference}`,
        ],
      );
      await notify(
        {
          userId: commission.ambassador_id,
          type: "commission_paid",
          title: "Commission paid",
          body: `GH₵${(Number(commission.amount_minor) / 100).toFixed(2)} has been sent to you. Reference ${reference}.`,
          link: "/ambassador/commissions",
        },
        tx,
      );
    });
  } else if (action === "void") {
    if (commission.status === "paid") {
      return NextResponse.json({ error: "A paid commission cannot be voided; record a refund instead." }, { status: 409 });
    }
    await query("update ambassador_commissions set status = 'void' where id = $1", [commission.id]);
    await notify({
      userId: commission.ambassador_id,
      type: "commission_voided",
      title: "A commission was withdrawn",
      body: `Commission ${commission.commission_ref} has been withdrawn. Contact support if you have questions.`,
      link: "/ambassador/commissions",
    });
  } else {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  await writeAudit({
    action: `ambassador_commission.${action}`,
    actorId: admin.id,
    actorRole: "admin",
    entityType: "ambassador_commission",
    entityId: commission.id,
    detail: { reference: reference || null },
  });

  return NextResponse.json({ ok: true });
}
