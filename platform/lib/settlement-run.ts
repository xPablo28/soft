import "server-only";
import { query, queryOne, transaction } from "./db";
import { nextReference } from "./references";
import { writeAudit } from "./audit";
import { notify } from "./notifications";

/**
 * Settlement run.
 *
 * One settlement covers one manager and one period. It is built only from:
 *   - bookings that have started (checked_in / completed), paid, unsettled
 *   - one-month reservation compensations that are eligible or approved
 * It is approved by an administrator, then marked paid with a real payment
 * reference. Amounts are copied from the source rows; nothing is typed by hand.
 */

export type SettlementPreview = {
  managerId: string;
  managerName: string;
  bookingCount: number;
  grossMinor: number;
  commissionMinor: number;
  netAccommodationMinor: number;
  compensationCount: number;
  compensationMinor: number;
  totalMinor: number;
};

export async function settlementPreview(managerId: string): Promise<SettlementPreview | null> {
  const manager = await queryOne<{ id: string; full_name: string }>(
    "select id, full_name from users where id = $1 and role = 'manager'",
    [managerId],
  );
  if (!manager) return null;

  const bookings = await query<{ gross: string; commission: string; net: string; count: string }>(
    `select coalesce(sum(b.total_minor),0)::text as gross,
            coalesce(sum(b.platform_commission_minor),0)::text as commission,
            coalesce(sum(b.manager_payout_minor),0)::text as net,
            count(*)::text as count
       from bookings b join hostels h on h.id = b.hostel_id
      where h.manager_id = $1 and h.is_demo = false
        and b.status in ('checked_in','completed')
        and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))
        and b.settlement_id is null`,
    [managerId],
  );
  const compensation = await query<{ total: string; count: string }>(
    `select coalesce(sum(mc.amount_minor),0)::text as total, count(*)::text as count
       from manager_compensations mc
       join hostels h on h.id = mc.hostel_id
       join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
      where mc.manager_id = $1 and h.is_demo = false and mc.status in ('eligible','approved')`,
    [managerId],
  );
  const bookingRow = bookings[0];
  const money = Number(bookingRow?.gross ?? 0);
  const netAccommodationMinor = Number(bookingRow?.net ?? 0);
  const compensationMinor = Number(compensation[0]?.total ?? 0);
  if (Number(bookingRow?.count ?? 0) === 0 && Number(compensation[0]?.count ?? 0) === 0) return null;

  return {
    managerId: manager.id,
    managerName: manager.full_name,
    bookingCount: Number(bookingRow?.count ?? 0),
    grossMinor: money,
    commissionMinor: Number(bookingRow?.commission ?? 0),
    netAccommodationMinor,
    compensationCount: Number(compensation[0]?.count ?? 0),
    compensationMinor,
    totalMinor: netAccommodationMinor + compensationMinor,
  };
}

export type CreateSettlementResult =
  | { ok: true; settlementId: string; settlementRef: string; totalMinor: number }
  | { ok: false; error: string };

export async function createSettlement(args: {
  adminId: string;
  managerId: string;
  periodStart: string;
  periodEnd: string;
  notes?: string | null;
}): Promise<CreateSettlementResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(args.periodEnd)) {
    return { ok: false, error: "Choose the settlement period." };
  }
  if (args.periodEnd < args.periodStart) {
    return { ok: false, error: "The period end must be after the period start." };
  }

  const preview = await settlementPreview(args.managerId);
  if (!preview) {
    return {
      ok: false,
      error: "There is nothing to settle for this manager: no started, paid, unsettled bookings and no eligible compensation.",
    };
  }

  try {
    const result = await transaction(async (tx) => {
      // Lock the manager so two admins cannot create a duplicate run.
      await tx.query("select id from users where id = $1 for update", [args.managerId]);
      const existing = await tx.query<{ id: string }>(
        "select id from hostel_settlements where manager_id = $1 and status in ('draft','approved')",
        [args.managerId],
      );
      if (existing.rows.length > 0) {
        return {
          ok: false as const,
          error: "An open settlement already exists for this manager. Pay or void it before creating another.",
        };
      }

      const ref = await nextReference(tx, "settlement");
      const inserted = await tx.query<{ id: string }>(
        `insert into hostel_settlements (settlement_ref, manager_id, period_start, period_end, gross_minor,
                                         commission_minor, net_minor, status, notes, approved_by, approved_at)
         values ($1,$2,$3,$4,$5,$6,$7,'approved',$8,$9,now()) returning id`,
        [
          ref,
          args.managerId,
          args.periodStart,
          args.periodEnd,
          preview.grossMinor,
          preview.commissionMinor,
          preview.totalMinor,
          args.notes?.slice(0, 1000) ?? null,
          args.adminId,
        ],
      );
      const settlementId = inserted.rows[0].id;

      const bookings = await tx.query<{ id: string; manager_payout_minor: string; total_minor: string; platform_commission_minor: string }>(
        `select b.id, b.manager_payout_minor::text, b.total_minor::text, b.platform_commission_minor::text
           from bookings b join hostels h on h.id = b.hostel_id
          where h.manager_id = $1 and h.is_demo = false
            and b.status in ('checked_in','completed')
            and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))
            and b.settlement_id is null
          for update of b`,
        [args.managerId],
      );
      for (const booking of bookings.rows) {
        await tx.query("update bookings set settlement_id = $2, updated_at = now() where id = $1", [
          booking.id,
          settlementId,
        ]);
      }

      const compensations = await tx.query<{ id: string; amount_minor: string }>(
        `select mc.id, mc.amount_minor::text
           from manager_compensations mc
           join hostels h on h.id = mc.hostel_id
           join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
          where mc.manager_id = $1 and h.is_demo = false and mc.status in ('eligible','approved')
          for update of mc`,
        [args.managerId],
      );
      for (const compensation of compensations.rows) {
        await tx.query(
          "update manager_compensations set status = 'approved', approved_at = coalesce(approved_at, now()), approved_by = $2, settlement_id = $3, updated_at = now() where id = $1",
          [compensation.id, args.adminId, settlementId],
        );
      }

      // Ledger: one entry per settlement (a debit against the payable balance).
      const ledgerRef = await nextReference(tx, "ledger");
      await tx.query(
        `insert into ledger_entries (entry_ref, category, direction, amount_minor, manager_id, settlement_id, description)
         values ($1,'hostel_settlement','debit',$2,$3,$4,$5)`,
        [
          ledgerRef,
          preview.totalMinor,
          args.managerId,
          settlementId,
          `Settlement ${ref} for ${args.periodStart} to ${args.periodEnd}`,
        ],
      );

      return {
        ok: true as const,
        settlementId,
        settlementRef: ref,
        totalMinor: preview.totalMinor,
        compensationCount: preview.compensationCount,
        bookingCount: preview.bookingCount,
      };
    });

    if (!result.ok) return { ok: false, error: result.error };

    await notify({
      userId: args.managerId,
      type: "settlement_created",
      title: "A settlement has been prepared",
      body: `Settlement ${result.settlementRef} for ${args.periodStart} to ${args.periodEnd} has been approved: GH₵${(result.totalMinor / 100).toFixed(2)}. It will be paid to your recorded payout account.`,
      link: "/manager/settlements",
    });
    await writeAudit({
      action: "settlement.created",
      actorId: args.adminId,
      actorRole: "admin",
      entityType: "settlement",
      entityId: result.settlementId,
      detail: {
        settlement_ref: result.settlementRef,
        total_minor: result.totalMinor,
        booking_count: result.bookingCount,
        compensation_count: result.compensationCount,
      },
    });

    return { ok: true, settlementId: result.settlementId, settlementRef: result.settlementRef, totalMinor: result.totalMinor };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/open settlement|unique|duplicate/i.test(message)) {
      return { ok: false, error: message.includes("open settlement") ? message : "A settlement for this manager already exists." };
    }
    throw error;
  }
}

/** Mark an approved settlement as paid, with the bank or MoMo reference. */
export async function paySettlement(args: {
  adminId: string;
  settlementId: string;
  paymentReference: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const reference = args.paymentReference.trim();
  if (reference.length < 4) return { ok: false, error: "Record the bank or mobile money payment reference." };

  return transaction(async (tx) => {
    const settlement = await tx.query<{
      id: string; manager_id: string; status: string; settlement_ref: string; net_minor: string;
    }>(
      "select id, manager_id, status, settlement_ref, net_minor::text from hostel_settlements where id = $1 for update",
      [args.settlementId],
    );
    const row = settlement.rows[0];
    if (!row) return { ok: false, error: "Settlement not found." };
    if (row.status !== "approved") return { ok: false, error: `This settlement is ${row.status}.` };
    const demoRecords = await tx.query<{ contains_demo: boolean }>(
      `select
         exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.settlement_id = $1 and h.is_demo)
         or exists (select 1 from manager_compensations mc join hostels h on h.id = mc.hostel_id where mc.settlement_id = $1 and h.is_demo)
         as contains_demo`,
      [row.id],
    );
    if (demoRecords.rows[0]?.contains_demo) {
      return { ok: false, error: "Settlements containing presentation-only demo records cannot be paid." };
    }

    await tx.query(
      "update hostel_settlements set status = 'paid', paid_at = now(), payment_reference = $2, updated_at = now() where id = $1",
      [row.id, reference],
    );
    await tx.query(
      "update manager_compensations set status = 'paid', paid_at = now(), updated_at = now() where settlement_id = $1",
      [row.id],
    );
    await notify(
      {
        userId: row.manager_id,
        type: "settlement_paid",
        title: "Settlement paid",
        body: `Settlement ${row.settlement_ref} of GH₵${(Number(row.net_minor) / 100).toFixed(2)} has been paid. Reference ${reference}.`,
        link: "/manager/settlements",
      },
      tx,
    );
    return { ok: true };
  });
}
