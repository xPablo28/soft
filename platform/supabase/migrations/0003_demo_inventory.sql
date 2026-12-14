-- Explicitly identify showcase inventory, retain manager-archived records for
-- audit/history, and keep simulated checkouts out of the real payment states.
alter table hostels
  add column if not exists is_demo boolean not null default false,
  add column if not exists archived_at timestamptz;

create index if not exists hostels_demo_status_idx
  on hostels (is_demo, status)
  where is_demo;

-- Demo is a distinct provider and terminal state. It is intentionally not
-- `paid`, so existing settlement, refund and ledger queries cannot mistake a
-- presentation simulation for collected funds.
alter table payments drop constraint if exists payments_provider_check;
alter table payments
  add constraint payments_provider_check
  check (provider in ('paystack','sandbox','demo'));

alter table payments drop constraint if exists payments_status_check;
alter table payments
  add constraint payments_status_check
  check (status in (
    'pending','initialized','paid','failed','abandoned','refunded',
    'partially_refunded','demo'
  ));

-- Prevent any real-payment path (including refunds and settlement reports) from
-- ever treating a demo provider row as paid, refunded, or otherwise real money.
alter table payments drop constraint if exists payments_demo_provider_status_check;
alter table payments
  add constraint payments_demo_provider_status_check
  check (
    (provider = 'demo' and status in ('pending','initialized','failed','abandoned','demo'))
    or (provider <> 'demo' and status <> 'demo')
  );

-- Keep the provider bound to the listing, so a demo hostel can never be given a
-- real Paystack/sandbox payment row and a real hostel cannot use demo checkout.
create or replace function guard_demo_payment_provider()
returns trigger
language plpgsql
as $$
declare
  linked_to_demo boolean := false;
begin
  select exists (
    select 1 from bookings b join hostels h on h.id = b.hostel_id
     where b.id = new.booking_id and h.is_demo
    union all
    select 1 from reservations r join hostels h on h.id = r.hostel_id
     where r.id = new.reservation_id and h.is_demo
  ) into linked_to_demo;

  if linked_to_demo and new.provider <> 'demo' then
    raise exception 'Demo listings must use the demo payment provider.';
  end if;
  if new.provider = 'demo' and (not linked_to_demo or new.purpose = 'extension') then
    raise exception 'The demo payment provider is reserved for demo bookings and reservations.';
  end if;
  return new;
end;
$$;

drop trigger if exists payments_demo_listing_provider_guard on payments;
create trigger payments_demo_listing_provider_guard
  before insert or update on payments
  for each row execute function guard_demo_payment_provider();

-- A presentation reservation may be confirmed for workflow demonstration, but
-- must never create a manager compensation obligation.
create or replace function guard_demo_manager_compensation()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from hostels h where h.id = new.hostel_id and h.is_demo
    union all
    select 1 from reservations r join hostels h on h.id = r.hostel_id
     where r.id = new.reservation_id and h.is_demo
  ) then
    raise exception 'Demo reservations cannot create manager compensation.';
  end if;
  return new;
end;
$$;

drop trigger if exists manager_compensations_demo_guard on manager_compensations;
create trigger manager_compensations_demo_guard
  before insert or update on manager_compensations
  for each row execute function guard_demo_manager_compensation();

-- Demo bookings must not generate ambassador commissions.
create or replace function guard_demo_ambassador_commission()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from bookings b join hostels h on h.id = b.hostel_id
     where b.id = new.booking_id and h.is_demo
  ) then
    raise exception 'Demo bookings cannot create ambassador commissions.';
  end if;
  return new;
end;
$$;

drop trigger if exists ambassador_commissions_demo_guard on ambassador_commissions;
create trigger ambassador_commissions_demo_guard
  before insert or update on ambassador_commissions
  for each row execute function guard_demo_ambassador_commission();

-- No real-money ledger entry or refund may refer to a demo payment, booking,
-- reservation, hostel, or settlement containing demo inventory.
create or replace function guard_demo_ledger_entry()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from hostels h where h.id = new.hostel_id and h.is_demo)
     or exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.id = new.booking_id and h.is_demo)
     or exists (select 1 from reservations r join hostels h on h.id = r.hostel_id where r.id = new.reservation_id and h.is_demo)
     or exists (select 1 from payments p where p.id = new.payment_id and p.provider = 'demo')
     or exists (
       select 1 from bookings b join hostels h on h.id = b.hostel_id
        where b.settlement_id = new.settlement_id and h.is_demo
     )
     or exists (
       select 1 from manager_compensations mc join hostels h on h.id = mc.hostel_id
        where mc.settlement_id = new.settlement_id and h.is_demo
     ) then
    raise exception 'Demo records cannot create real-money ledger entries.';
  end if;
  return new;
end;
$$;

drop trigger if exists ledger_entries_demo_guard on ledger_entries;
create trigger ledger_entries_demo_guard
  before insert or update on ledger_entries
  for each row execute function guard_demo_ledger_entry();

create or replace function guard_demo_refund()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from payments p
     where p.id = new.payment_id and (
       p.provider = 'demo'
       or exists (select 1 from bookings b join hostels h on h.id = b.hostel_id where b.id = p.booking_id and h.is_demo)
       or exists (select 1 from reservations r join hostels h on h.id = r.hostel_id where r.id = p.reservation_id and h.is_demo)
     )
  ) then
    raise exception 'Demo checkouts cannot create refunds.';
  end if;
  return new;
end;
$$;

drop trigger if exists refunds_demo_guard on refunds;
create trigger refunds_demo_guard
  before insert or update on refunds
  for each row execute function guard_demo_refund();
