import "server-only";
import { query } from "./db";

/**
 * Administrative reads. Admin screens are the only place where platform-wide
 * finance crosses manager boundaries; support agents are limited to the
 * screens that do not expose money (see requireStaff in lib/auth).
 */

export type AdminOverview = {
  students: number;
  managers: number;
  ambassadors: number;
  approved_hostels: number;
  pending_hostels: number;
  reservations_awaiting_manager: number;
  live_bookings: number;
  open_tickets: number;
  revenue_reservation_minor: string;
  revenue_commission_minor: string;
  manager_payable_minor: string;
  ambassador_payable_minor: string;
  refunds_minor: string;
  reservations_requiring_action: number;
};

export async function adminOverview(): Promise<AdminOverview> {
  const rows = await query<Record<string, string>>(
    `select
      (select count(*) from users where role = 'student' and status = 'active')::text as students,
      (select count(*) from users where role = 'manager' and status = 'active')::text as managers,
      (select count(*) from users where role = 'ambassador' and status = 'active')::text as ambassadors,
      (select count(*) from hostels where status = 'approved' and is_demo = false)::text as approved_hostels,
      (select count(*) from hostels where status = 'submitted' and is_demo = false)::text as pending_hostels,
      (select count(*) from reservations r join hostels h on h.id = r.hostel_id
        where h.is_demo = false and r.status = 'awaiting_manager')::text as reservations_awaiting_manager,
      (select count(*) from bookings b join hostels h on h.id = b.hostel_id
        where h.is_demo = false and b.status in ('confirmed','checked_in'))::text as live_bookings,
      (select count(*) from support_tickets where status in ('open','in_progress','waiting_on_user'))::text as open_tickets,
      coalesce((select sum(amount_minor) from ledger_entries where category = 'reservation_fee' and direction = 'credit'),0)::text as revenue_reservation_minor,
      coalesce((select sum(amount_minor) from ledger_entries where category = 'platform_accommodation_commission' and direction = 'credit'),0)::text as revenue_commission_minor,
      coalesce((select sum(amount_minor) from ledger_entries where category = 'manager_accommodation_payable' and direction = 'credit'),0)::text as manager_payable_minor,
      coalesce((select sum(ac.amount_minor) from ambassador_commissions ac
        join bookings b on b.id = ac.booking_id join hostels h on h.id = b.hostel_id
        where h.is_demo = false and ac.status in ('pending','approved')),0)::text as ambassador_payable_minor,
      coalesce((select sum(rf.amount_minor) from refunds rf
        join payments p on p.id = rf.payment_id
        left join bookings b on b.id = p.booking_id
        left join reservations r on r.id = p.reservation_id
        left join hostels h on h.id = coalesce(b.hostel_id, r.hostel_id)
        where p.provider <> 'demo' and coalesce(h.is_demo, false) = false
          and rf.status in ('requested','approved','processing')),0)::text as refunds_minor,
      (select count(*) from reservations r join hostels h on h.id = r.hostel_id
        where h.is_demo = false and (r.status = 'rejected' or (r.status = 'awaiting_manager' and r.manager_confirmation = 'rejected')))::text as reservations_requiring_action`,
  );
  const row = rows[0] ?? {};
  const number = (key: string) => Number(row[key] ?? 0);
  const text = (key: string) => row[key] ?? "0";
  return {
    students: number("students"),
    managers: number("managers"),
    ambassadors: number("ambassadors"),
    approved_hostels: number("approved_hostels"),
    pending_hostels: number("pending_hostels"),
    reservations_awaiting_manager: number("reservations_awaiting_manager"),
    live_bookings: number("live_bookings"),
    open_tickets: number("open_tickets"),
    revenue_reservation_minor: text("revenue_reservation_minor"),
    revenue_commission_minor: text("revenue_commission_minor"),
    manager_payable_minor: text("manager_payable_minor"),
    ambassador_payable_minor: text("ambassador_payable_minor"),
    refunds_minor: text("refunds_minor"),
    reservations_requiring_action: number("reservations_requiring_action"),
  };
}

export type FinanceCategory = { category: string; label: string; credit: string; debit: string; net: string };

const CATEGORY_LABELS: Record<string, string> = {
  reservation_fee: "Reservation fees collected",
  accommodation_payment: "Accommodation payments collected",
  platform_reservation_revenue: "Platform reservation revenue",
  platform_accommodation_commission: "Platform accommodation commission",
  manager_reservation_compensation: "Manager reservation compensation",
  manager_accommodation_payable: "Manager accommodation payable",
  ambassador_commission: "Ambassador commission",
  payment_processing_fee: "Payment processing fees",
  refund: "Refunds",
  hostel_settlement: "Hostel settlements paid",
  adjustment: "Adjustments",
};

/** Separate finance categories, straight from the ledger. No fabricated totals. */
export async function financeByCategory(from?: string, to?: string): Promise<FinanceCategory[]> {
  const rows = await query<{ category: string; credit: string; debit: string; net: string }>(
    `select category,
            coalesce(sum(case when direction = 'credit' then amount_minor else 0 end),0)::text as credit,
            coalesce(sum(case when direction = 'debit' then amount_minor else 0 end),0)::text as debit,
            coalesce(sum(case when direction = 'credit' then amount_minor else -amount_minor end),0)::text as net
       from ledger_entries le
      where ($1::date is null or le.created_at >= $1::date)
        and ($2::date is null or le.created_at < ($2::date + interval '1 day'))
        and not exists (select 1 from hostels h where h.is_demo and (
          le.hostel_id = h.id
          or exists (select 1 from bookings b where b.id = le.booking_id and b.hostel_id = h.id)
          or exists (select 1 from reservations r where r.id = le.reservation_id and r.hostel_id = h.id)
          or exists (select 1 from bookings b where b.settlement_id = le.settlement_id and b.hostel_id = h.id)
          or exists (select 1 from manager_compensations mc where mc.settlement_id = le.settlement_id and mc.hostel_id = h.id)
        ))
        and not exists (select 1 from payments p where p.id = le.payment_id and p.provider = 'demo')
      group by category order by category`,
    [from ?? null, to ?? null],
  );
  return rows.map((row) => ({ ...row, label: CATEGORY_LABELS[row.category] ?? row.category }));
}

export type PaymentRow = {
  id: string;
  transaction_ref: string;
  provider: string;
  purpose: string;
  status: string;
  amount_minor: string;
  channel: string | null;
  paid_at: string | null;
  created_at: string;
  student_name: string;
  student_ref: string | null;
  provider_reference: string | null;
  failure_reason: string | null;
};

export async function recentPayments(limit = 50, status?: string): Promise<PaymentRow[]> {
  return query<PaymentRow>(
    `select p.id, p.transaction_ref, p.provider, p.purpose, p.status, p.amount_minor::text, p.channel,
            p.paid_at, p.created_at, u.full_name as student_name, sp.student_ref,
            p.provider_reference, p.failure_reason
       from payments p
       join users u on u.id = p.student_id
       left join student_profiles sp on sp.user_id = p.student_id
      where ($2::text is null or p.status = $2::text)
      order by p.created_at desc limit $1`,
    [limit, status ?? null],
  );
}

export type RefundRow = {
  id: string;
  refund_ref: string;
  amount_minor: string;
  status: string;
  reason: string;
  requested_at: string;
  processed_at: string | null;
  payment_ref: string;
  student_name: string;
};

export async function refunds(limit = 50): Promise<RefundRow[]> {
  return query<RefundRow>(
    `select r.id, r.refund_ref, r.amount_minor::text, r.status, r.reason, r.created_at as requested_at,
            r.completed_at as processed_at, p.transaction_ref as payment_ref, u.full_name as student_name
       from refunds r
       join payments p on p.id = r.payment_id
       join users u on u.id = p.student_id
       left join bookings b on b.id = coalesce(r.booking_id, p.booking_id)
       left join reservations res on res.id = coalesce(r.reservation_id, p.reservation_id)
       left join hostels h on h.id = coalesce(b.hostel_id, res.hostel_id)
      where p.provider <> 'demo' and coalesce(h.is_demo, false) = false
      order by r.created_at desc limit $1`,
    [limit],
  );
}

export type AuditRow = {
  id: string;
  action: string;
  actor_role: string | null;
  actor_name: string | null;
  entity_type: string | null;
  entity_id: string | null;
  detail: unknown;
  created_at: string;
};

export async function recentAudit(limit = 60, entityType?: string): Promise<AuditRow[]> {
  return query<AuditRow>(
    `select a.id, a.action, a.actor_role, u.full_name as actor_name, a.entity_type, a.entity_id, a.detail, a.created_at
       from audit_logs a left join users u on u.id = a.actor_id
      where ($2::text is null or a.entity_type = $2::text)
      order by a.created_at desc limit $1`,
    [limit, entityType ?? null],
  );
}
