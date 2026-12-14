import "server-only";
import type { Tx } from "./db";
import { query } from "./db";

/**
 * Settlement and compensation rules.
 *
 * - A confirmed instant booking is payable to the manager after the platform
 *   commission, once the stay has started (checked in) or completed.
 * - A one-month reservation earns GH₵140 manager compensation only after the
 *   manager confirmed the allocation and the reservation period was honoured.
 * - Amounts are integer pesewas throughout. Nothing here is shown to students.
 */

export type SettlementCandidate = {
  manager_id: string;
  hostel_id: string;
  booking_id: string;
  booking_ref: string;
  gross_minor: string;
  commission_minor: string;
  net_minor: string;
  accommodation_start: string;
};

/** Bookings whose accommodation has begun and which are not yet settled. */
export async function unsettledBookings(managerId: string): Promise<SettlementCandidate[]> {
  return query<SettlementCandidate>(
    `select h.manager_id, b.hostel_id, b.id as booking_id, b.booking_ref,
            b.total_minor::text as gross_minor, b.platform_commission_minor::text as commission_minor,
            b.manager_payout_minor::text as net_minor, b.accommodation_start::text
       from bookings b join hostels h on h.id = b.hostel_id
      where h.manager_id = $1 and h.is_demo = false
        and b.status in ('checked_in','completed')
        and b.settlement_id is null
        and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))
      order by b.accommodation_start`,
    [managerId],
  );
}

export type CompensationRow = {
  id: string;
  compensation_ref: string;
  amount_minor: string;
  status: string;
  period: string;
  eligible_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  reservation_ref: string;
  hostel_name: string;
  manager_name: string;
};

export async function compensationsForManager(managerId: string): Promise<CompensationRow[]> {
  return query<CompensationRow>(
    `select mc.id, mc.compensation_ref, mc.amount_minor::text, mc.status, mc.period,
            mc.eligible_at, mc.approved_at, mc.paid_at,
            r.reservation_ref, h.name as hostel_name, u.full_name as manager_name
       from manager_compensations mc
       join reservations r on r.id = mc.reservation_id and r.hostel_id = mc.hostel_id
       join hostels h on h.id = mc.hostel_id and h.is_demo = false
       join users u on u.id = mc.manager_id
      where mc.manager_id = $1
      order by mc.created_at desc`,
    [managerId],
  );
}

export async function compensationsForAdmin(status?: string): Promise<CompensationRow[]> {
  const where = status ? "where h.is_demo = false and mc.status = $1" : "where h.is_demo = false";
  return query<CompensationRow>(
    `select mc.id, mc.compensation_ref, mc.amount_minor::text, mc.status, mc.period,
            mc.eligible_at, mc.approved_at, mc.paid_at,
            r.reservation_ref, h.name as hostel_name, u.full_name as manager_name
       from manager_compensations mc
       join reservations r on r.id = mc.reservation_id and r.hostel_id = mc.hostel_id
       join hostels h on h.id = mc.hostel_id
       join users u on u.id = mc.manager_id
      ${where}
      order by mc.created_at desc`,
    status ? [status] : [],
  );
}

export type SettlementRow = {
  id: string;
  settlement_ref: string;
  period_start: string;
  period_end: string;
  gross_minor: string;
  commission_minor: string;
  net_minor: string;
  status: string;
  notes: string | null;
  created_at: string;
  paid_at: string | null;
  payment_reference: string | null;
  manager_name: string;
  booking_count: string;
};

export async function settlementsForManager(managerId: string): Promise<SettlementRow[]> {
  return query<SettlementRow>(
    `select s.id, s.settlement_ref, s.period_start::text, s.period_end::text, s.gross_minor::text,
            s.commission_minor::text, s.net_minor::text, s.status, s.notes, s.created_at, s.paid_at,
            s.payment_reference, u.full_name as manager_name,
            (select count(*) from bookings b join hostels h on h.id = b.hostel_id
              where b.settlement_id = s.id and h.is_demo = false)::text as booking_count
       from hostel_settlements s join users u on u.id = s.manager_id
      where s.manager_id = $1
        and not exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.settlement_id = s.id and h.is_demo)
        and not exists (select 1 from manager_compensations mc join hostels h on h.id = mc.hostel_id where mc.settlement_id = s.id and h.is_demo)
      order by s.created_at desc`,
    [managerId],
  );
}

/** Manager compensation total that is approved but not yet paid. */
export async function payableCompensation(managerId: string): Promise<number> {
  const rows = await query<{ total: string }>(
    `select coalesce(sum(mc.amount_minor),0)::text as total
       from manager_compensations mc
       join hostels h on h.id = mc.hostel_id and h.is_demo = false
       join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
      where mc.manager_id = $1 and mc.status in ('eligible','approved')`,
    [managerId],
  );
  return Number(rows[0]?.total ?? 0);
}

export async function settlementTotals(managerId: string) {
  const rows = await query<{ gross: string; commission: string; net: string; settled_net: string }>(
    `select
       coalesce(sum(b.total_minor),0)::text as gross,
       coalesce(sum(b.platform_commission_minor),0)::text as commission,
       coalesce(sum(b.manager_payout_minor),0)::text as net,
       coalesce(sum(case when b.settlement_id is not null then b.manager_payout_minor else 0 end),0)::text as settled_net
     from bookings b join hostels h on h.id = b.hostel_id
      where h.manager_id = $1 and h.is_demo = false
        and b.status in ('checked_in','completed')
        and exists (select 1 from payments p where p.id = b.payment_id and p.provider <> 'demo' and p.status in ('paid','partially_refunded'))`,
    [managerId],
  );
  const row = rows[0] ?? { gross: "0", commission: "0", net: "0", settled_net: "0" };
  return {
    gross: Number(row.gross),
    commission: Number(row.commission),
    net: Number(row.net),
    settledNet: Number(row.settled_net),
    pendingNet: Number(row.net) - Number(row.settled_net),
  };
}
