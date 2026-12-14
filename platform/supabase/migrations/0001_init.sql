-- ===========================================================================
-- Student hostel marketplace for Ghana.
--
-- Conventions
--   * UUID primary keys (gen_random_uuid), foreign keys everywhere.
--   * Money is stored as integer minor units (pesewas). GH₵100 = 10000.
--   * All timestamps are timestamptz, stored in UTC.
--   * Public references (STU-000039, BK-2027-000145, ...) are generated in
--     the application inside the same transaction that creates the record.
--   * Row Level Security is enabled with no policies: the anon and
--     authenticated Supabase keys cannot read or write anything. All access
--     goes through the application server, which connects as the database
--     owner and enforces role-based access in code and in SQL.
-- ===========================================================================

-- gen_random_uuid() is built into PostgreSQL 13+; no extension is required.
-- ---------------------------------------------------------------------------
-- Reference sequences (formatted references, grouped by year)
-- ---------------------------------------------------------------------------
create table if not exists reference_sequences (
  kind text primary key,
  year integer not null,
  last_value integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Platform settings (editable in the administrator dashboard)
-- ---------------------------------------------------------------------------
create table if not exists platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Users and profiles
-- ---------------------------------------------------------------------------
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('student','manager','ambassador','admin','support')),
  full_name text not null,
  email text not null,
  phone text,
  password_hash text,
  email_verified_at timestamptz,
  status text not null default 'active' check (status in ('active','suspended','pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists users_email_key on users (lower(email));
create index if not exists users_role_idx on users (role, created_at desc);

create table if not exists auth_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  ip_hash text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists auth_sessions_user_idx on auth_sessions (user_id, expires_at desc);

create table if not exists auth_throttle (
  key text primary key,
  failures integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists request_throttle (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

-- Students
create table if not exists student_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  student_ref text unique,
  educational_stage text,
  preferred_university_id uuid,
  programme_of_study text,
  admission_status text not null default 'planning_to_apply'
    check (admission_status in (
      'planning_to_apply','application_submitted','awaiting_admission',
      'admission_received','admission_accepted','admission_declined',
      'university_changed','currently_enrolled'
    )),
  expected_academic_year text,
  expected_arrival_date date,
  admission_status_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A student can apply to several universities.
create table if not exists student_universities (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references users(id) on delete cascade,
  university_id uuid not null,
  is_preferred boolean not null default false,
  created_at timestamptz not null default now(),
  unique (student_id, university_id)
);

-- Hostel managers
create table if not exists hostel_managers (
  user_id uuid primary key references users(id) on delete cascade,
  business_name text,
  manager_ref text unique,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  verification_notes text,
  national_id_reference text,
  payout_method text,
  payout_account_name text,
  payout_account_number text,
  payout_bank text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- University and campus directory
-- ---------------------------------------------------------------------------
create table if not exists universities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  city text not null,
  region text,
  description text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists universities_name_key on universities (lower(name));

create table if not exists campuses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references universities(id) on delete cascade,
  name text not null,
  address text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (university_id, name)
);

-- This reference can only be added after campuses exists; keep it idempotent for
-- both new databases and installs that already have the column.
alter table student_universities
  add column if not exists campus_id uuid references campuses(id) on delete set null;

-- Forward references are added defensively so this file can be re-applied.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'student_profiles_preferred_university_fk') then
    alter table student_profiles
      add constraint student_profiles_preferred_university_fk
      foreign key (preferred_university_id) references universities(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'student_universities_university_fk') then
    alter table student_universities
      add constraint student_universities_university_fk
      foreign key (university_id) references universities(id) on delete cascade;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Hostels
-- ---------------------------------------------------------------------------
create table if not exists hostels (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references users(id) on delete restrict,
  campus_id uuid references campuses(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  address text,
  area text not null,
  city text not null default 'Accra',
  latitude numeric(9,6),
  longitude numeric(9,6),
  distance_from_campus_km numeric(5,2),
  security_information text,
  facilities text[] not null default '{}',
  house_rules text,
  check_in_information text,
  status text not null default 'draft'
    check (status in ('draft','submitted','approved','rejected','suspended')),
  verification_notes text,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hostels_status_idx on hostels (status, created_at desc);
create index if not exists hostels_manager_idx on hostels (manager_id);
create index if not exists hostels_campus_idx on hostels (campus_id);
create index if not exists hostels_area_idx on hostels (lower(area));

create table if not exists hostel_photos (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  mime_type text not null,
  data bytea not null,
  caption text,
  sort_order integer not null default 0,
  byte_size integer not null,
  created_at timestamptz not null default now()
);
create index if not exists hostel_photos_hostel_idx on hostel_photos (hostel_id, sort_order);

create table if not exists room_categories (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  name text not null,
  occupancy integer not null check (occupancy between 1 and 8),
  price_minor bigint not null check (price_minor > 0),
  billing_period text not null default 'year' check (billing_period in ('year','semester','month')),
  facilities text[] not null default '{}',
  description text,
  total_rooms integer not null default 0 check (total_rooms >= 0),
  available_rooms integer not null default 0 check (available_rooms >= 0),
  reservation_slots integer not null default 0 check (reservation_slots >= 0),
  reservation_slots_committed integer not null default 0 check (reservation_slots_committed >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hostel_id, name),
  constraint room_categories_available_le_total check (available_rooms <= total_rooms),
  constraint room_categories_committed_le_slots check (reservation_slots_committed <= reservation_slots)
);
create index if not exists room_categories_hostel_idx on room_categories (hostel_id);

-- Inventory is counted per physical room. Holds prevent double selling while a
-- payment is being confirmed; expired holds are released by the maintenance job.
create table if not exists room_inventory (
  id uuid primary key default gen_random_uuid(),
  room_category_id uuid not null references room_categories(id) on delete cascade,
  room_number text not null,
  status text not null default 'available'
    check (status in ('available','held','committed','occupied','maintenance')),
  hold_expires_at timestamptz,
  booking_id uuid,
  reservation_id uuid,
  updated_at timestamptz not null default now(),
  unique (room_category_id, room_number)
);
create index if not exists room_inventory_status_idx on room_inventory (room_category_id, status);

-- ---------------------------------------------------------------------------
-- Reservations (advance reservation, Mode B)
-- ---------------------------------------------------------------------------
create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  reservation_ref text not null unique,
  student_id uuid not null references users(id) on delete restrict,
  hostel_id uuid not null references hostels(id) on delete restrict,
  room_category_id uuid not null references room_categories(id) on delete restrict,
  university_id uuid references universities(id) on delete set null,
  package_code text not null check (package_code in ('one_week','two_weeks','one_month')),
  package_days integer not null check (package_days in (7,14,30)),
  amount_minor bigint not null check (amount_minor > 0),
  platform_share_minor bigint not null check (platform_share_minor >= 0),
  manager_compensation_minor bigint not null default 0 check (manager_compensation_minor >= 0),
  currency text not null default 'GHS',
  start_date date not null,
  expiry_date date not null,
  status text not null default 'pending_payment'
    check (status in (
      'pending_payment','awaiting_manager','allocation_confirmed','accommodation_ready',
      'active','expired','cancelled','refunded','disputed','rejected'
    )),
  manager_confirmation text not null default 'pending'
    check (manager_confirmation in ('pending','confirmed','rejected')),
  allocation_type text check (allocation_type in ('specific_room','room_category')),
  allocated_room_inventory_id uuid references room_inventory(id) on delete set null,
  allocated_room_number text,
  manager_confirmed_at timestamptz,
  manager_rejection_reason text,
  compensation_status text not null default 'not_eligible'
    check (compensation_status in ('not_eligible','pending','eligible','approved','paid','void')),
  payment_id uuid,
  student_accepted_terms_at timestamptz not null,
  admission_status_at_reservation text,
  extension_count integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservations_dates check (expiry_date >= start_date)
);
create index if not exists reservations_student_idx on reservations (student_id, created_at desc);
create index if not exists reservations_hostel_idx on reservations (hostel_id, created_at desc);
create index if not exists reservations_status_idx on reservations (status, expiry_date);
create index if not exists reservations_comp_status_idx on reservations (compensation_status);

create table if not exists reservation_extensions (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references reservations(id) on delete cascade,
  requested_days integer not null check (requested_days in (7,14,30)),
  amount_minor bigint not null check (amount_minor >= 0),
  status text not null default 'requested'
    check (status in ('requested','approved','rejected','expired')),
  previous_expiry_date date not null,
  new_expiry_date date,
  manager_id uuid references users(id) on delete set null,
  decided_at timestamptz,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists reservation_extensions_res_idx on reservation_extensions (reservation_id);

-- ---------------------------------------------------------------------------
-- Instant bookings (Mode A)
-- ---------------------------------------------------------------------------
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  booking_ref text not null unique,
  student_id uuid not null references users(id) on delete restrict,
  hostel_id uuid not null references hostels(id) on delete restrict,
  room_category_id uuid not null references room_categories(id) on delete restrict,
  room_inventory_id uuid references room_inventory(id) on delete set null,
  room_number text,
  accommodation_start date not null,
  accommodation_end date not null,
  billing_period text not null check (billing_period in ('year','semester','month')),
  total_minor bigint not null check (total_minor > 0),
  platform_commission_minor bigint not null default 0 check (platform_commission_minor >= 0),
  manager_payout_minor bigint not null default 0 check (manager_payout_minor >= 0),
  currency text not null default 'GHS',
  status text not null default 'pending_payment'
    check (status in ('pending_payment','confirmed','checked_in','completed','cancelled','refunded')),
  hold_expires_at timestamptz,
  payment_id uuid,
  student_notes text,
  check_in_code text,
  confirmed_at timestamptz,
  ambassador_id uuid,
  ambassador_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_dates check (accommodation_end >= accommodation_start)
);
create index if not exists bookings_student_idx on bookings (student_id, created_at desc);
create index if not exists bookings_hostel_idx on bookings (hostel_id, created_at desc);
create index if not exists bookings_status_idx on bookings (status, created_at desc);

-- A student cannot hold two live bookings for the same room category.
create unique index if not exists bookings_one_live_per_student_category
  on bookings (student_id, room_category_id)
  where status in ('pending_payment','confirmed','checked_in');

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null unique,
  provider text not null check (provider in ('paystack','sandbox')),
  purpose text not null check (purpose in ('reservation','booking','extension')),
  student_id uuid not null references users(id) on delete restrict,
  reservation_id uuid references reservations(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'GHS',
  status text not null default 'pending'
    check (status in ('pending','initialized','paid','failed','abandoned','refunded','partially_refunded')),
  provider_reference text,
  provider_access_code text,
  authorization_url text,
  channel text,
  paid_at timestamptz,
  verified_at timestamptz,
  failure_reason text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists payments_provider_ref_key
  on payments (provider, provider_reference)
  where provider_reference is not null;
create index if not exists payments_student_idx on payments (student_id, created_at desc);
create index if not exists payments_status_idx on payments (status, created_at desc);

create table if not exists payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references payments(id) on delete cascade,
  provider text not null,
  event_type text not null,
  provider_reference text,
  payload jsonb not null,
  signature_valid boolean not null default false,
  processed boolean not null default false,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists payment_events_payment_idx on payment_events (payment_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Financial ledger: every money movement is a ledger entry, never a mutation
-- of a previous entry. Categories keep hostel funds separate from platform
-- revenue and from money owed to managers and ambassadors.
-- ---------------------------------------------------------------------------
create table if not exists ledger_entries (
  id uuid primary key default gen_random_uuid(),
  entry_ref text not null unique,
  category text not null check (category in (
    'reservation_fee','accommodation_payment','platform_reservation_revenue',
    'platform_accommodation_commission','manager_reservation_compensation',
    'manager_accommodation_payable','ambassador_commission','payment_processing_fee',
    'refund','hostel_settlement','adjustment'
  )),
  direction text not null check (direction in ('credit','debit')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'GHS',
  student_id uuid references users(id) on delete set null,
  manager_id uuid references users(id) on delete set null,
  ambassador_id uuid references users(id) on delete set null,
  hostel_id uuid references hostels(id) on delete set null,
  reservation_id uuid references reservations(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  payment_id uuid references payments(id) on delete set null,
  settlement_id uuid,
  description text,
  occurred_at timestamptz not null default now(),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ledger_category_idx on ledger_entries (category, occurred_at desc);
create index if not exists ledger_manager_idx on ledger_entries (manager_id, category);
create index if not exists ledger_ambassador_idx on ledger_entries (ambassador_id, category);

create table if not exists manager_compensations (
  id uuid primary key default gen_random_uuid(),
  compensation_ref text not null unique,
  manager_id uuid not null references users(id) on delete restrict,
  hostel_id uuid not null references hostels(id) on delete restrict,
  reservation_id uuid not null unique references reservations(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  period text not null,
  status text not null default 'pending'
    check (status in ('pending','eligible','approved','paid','void')),
  eligible_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references users(id) on delete set null,
  paid_at timestamptz,
  settlement_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists manager_comp_status_idx on manager_compensations (manager_id, status);

create table if not exists hostel_settlements (
  id uuid primary key default gen_random_uuid(),
  settlement_ref text not null unique,
  manager_id uuid not null references users(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  gross_minor bigint not null default 0,
  commission_minor bigint not null default 0,
  net_minor bigint not null default 0,
  status text not null default 'draft'
    check (status in ('draft','approved','paid','void')),
  notes text,
  approved_by uuid references users(id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists settlements_manager_idx on hostel_settlements (manager_id, created_at desc);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ledger_entries_settlement_fk') then
    alter table ledger_entries
      add constraint ledger_entries_settlement_fk
      foreign key (settlement_id) references hostel_settlements(id) on delete set null;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Ambassadors and referrals
-- ---------------------------------------------------------------------------
create table if not exists ambassadors (
  user_id uuid primary key references users(id) on delete cascade,
  ambassador_ref text not null unique,
  university_id uuid references universities(id) on delete set null,
  referral_code text not null unique,
  commission_rate_minor bigint not null default 1500 check (commission_rate_minor >= 0),
  invited_by uuid references users(id) on delete set null,
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ambassadors_code_idx on ambassadors (referral_code);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references ambassadors(user_id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  referral_code text not null,
  signed_up_at timestamptz not null default now(),
  unique (student_id)
);
create index if not exists referrals_ambassador_idx on referrals (ambassador_id, signed_up_at desc);

create table if not exists ambassador_commissions (
  id uuid primary key default gen_random_uuid(),
  commission_ref text not null unique,
  ambassador_id uuid not null references ambassadors(user_id) on delete cascade,
  booking_id uuid not null unique references bookings(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'pending'
    check (status in ('pending','approved','paid','void')),
  approved_at timestamptz,
  approved_by uuid references users(id) on delete set null,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now()
);
create index if not exists amb_comm_status_idx on ambassador_commissions (ambassador_id, status);

-- ---------------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------------
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  email_status text not null default 'queued' check (email_status in ('queued','sent','skipped','failed')),
  email_sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on notifications (user_id) where read_at is null;

-- ---------------------------------------------------------------------------
-- Live chat with the support desk
-- A visitor can talk to the support line without an account. Each browser gets
-- one opaque session; staff see the session as a single conversation. Messages
-- are screened for contact details before they are stored, exactly like the
-- signed-in message threads.
-- ---------------------------------------------------------------------------
create table if not exists chat_sessions (
  id uuid primary key default gen_random_uuid(),
  session_key text not null unique,
  visitor_name text,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists chat_sessions_recent_idx on chat_sessions (last_message_at desc);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references chat_sessions(id) on delete cascade,
  sender text not null check (sender in ('visitor','staff')),
  author_id uuid references users(id) on delete set null,
  author_name text,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_session_idx on chat_messages (session_id, created_at);

create table if not exists message_threads (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  kind text not null default 'support' check (kind in ('support','booking','reservation','manager')),
  student_id uuid references users(id) on delete cascade,
  manager_id uuid references users(id) on delete cascade,
  hostel_id uuid references hostels(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  reservation_id uuid references reservations(id) on delete set null,
  ticket_id uuid,
  status text not null default 'open' check (status in ('open','closed')),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists threads_student_idx on message_threads (student_id, last_message_at desc);
create index if not exists threads_manager_idx on message_threads (manager_id, last_message_at desc);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references message_threads(id) on delete cascade,
  sender_id uuid not null references users(id) on delete cascade,
  sender_role text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_thread_idx on messages (thread_id, created_at);

-- ---------------------------------------------------------------------------
-- Support tickets and disputes
-- ---------------------------------------------------------------------------
create table if not exists support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_ref text not null unique,
  user_id uuid not null references users(id) on delete cascade,
  category text not null check (category in (
    'booking','payment','hostel','reservation','refund','account','other'
  )),
  subject text not null,
  description text not null,
  related_booking_id uuid references bookings(id) on delete set null,
  related_reservation_id uuid references reservations(id) on delete set null,
  status text not null default 'open'
    check (status in ('open','under_review','awaiting_information','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references users(id) on delete set null,
  resolution_summary text,
  escalated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists tickets_status_idx on support_tickets (status, created_at desc);
create index if not exists tickets_user_idx on support_tickets (user_id, created_at desc);
create index if not exists tickets_assigned_idx on support_tickets (assigned_to, status);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'message_threads_ticket_fk') then
    alter table message_threads
      add constraint message_threads_ticket_fk
      foreign key (ticket_id) references support_tickets(id) on delete set null;
  end if;
end $$;

create table if not exists ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  actor_id uuid references users(id) on delete set null,
  event_type text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists refunds (
  id uuid primary key default gen_random_uuid(),
  refund_ref text not null unique,
  payment_id uuid not null references payments(id) on delete restrict,
  reservation_id uuid references reservations(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  amount_minor bigint not null check (amount_minor > 0),
  reason text not null,
  status text not null default 'requested'
    check (status in ('requested','approved','processing','completed','rejected')),
  requested_by uuid references users(id) on delete set null,
  approved_by uuid references users(id) on delete set null,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists refunds_status_idx on refunds (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Reviews (verified bookings only)
-- ---------------------------------------------------------------------------
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  booking_id uuid not null unique references bookings(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  overall_rating integer not null check (overall_rating between 1 and 5),
  cleanliness_rating integer check (cleanliness_rating between 1 and 5),
  security_rating integer check (security_rating between 1 and 5),
  location_rating integer check (location_rating between 1 and 5),
  facilities_rating integer check (facilities_rating between 1 and 5),
  comment text,
  status text not null default 'published' check (status in ('published','hidden','flagged')),
  created_at timestamptz not null default now()
);
create index if not exists reviews_hostel_idx on reviews (hostel_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references users(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb not null default '{}',
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_logs (created_at desc);
create index if not exists audit_entity_idx on audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Seed the settings that the application reads.
-- ---------------------------------------------------------------------------
insert into platform_settings (key, value, description) values
  ('reservation_packages', '{
      "one_week":  {"label":"1 week",  "days":7,  "amount_minor":10000, "platform_share_minor":10000, "manager_compensation_minor":0,    "recommended":false},
      "two_weeks": {"label":"2 weeks", "days":14, "amount_minor":15000, "platform_share_minor":15000, "manager_compensation_minor":0,    "recommended":true},
      "one_month": {"label":"1 month", "days":30, "amount_minor":28000, "platform_share_minor":14000, "manager_compensation_minor":14000, "recommended":false}
    }'::jsonb, 'Reservation prices and internal revenue split. Administrator editable.'),
  ('reservation_policy', '{
      "cancellation": "Reservation fees are non-refundable once a hostel manager has confirmed the allocation, except where the platform or the hostel fails to provide the reserved accommodation, a duplicate payment occurred, or a transaction is shown to be fraudulent.",
      "expiry_notice_days": 7,
      "extension_allowed": true
    }'::jsonb, 'Reservation terms shown to students before payment.'),
  ('accommodation_commission_rate', '{"basis_points": 1000}'::jsonb, 'Platform commission on instant bookings, in basis points (1000 = 10%).'),
  ('ambassador_commission', '{"amount_minor": 1500}'::jsonb, 'Commission per qualifying completed booking (GH₵15).'),
  ('payment_processing_fee', '{"basis_points": 195, "fixed_minor": 0}'::jsonb, 'Assumed provider fee used in accounting only; reconcile against provider statements.'),
  ('brand', '{"name": "Hostel Ghana", "short": "HG", "support_email": "support@hostelghana.example"}'::jsonb, 'Product name and support address. Replace support email before launch.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled, with no policies. Only the owner role (used by
-- the application server) can read or write. Supabase anon/authenticated keys
-- have no access.
-- ---------------------------------------------------------------------------
alter table users enable row level security;
alter table auth_sessions enable row level security;
alter table auth_throttle enable row level security;
alter table request_throttle enable row level security;
alter table student_profiles enable row level security;
alter table student_universities enable row level security;
alter table hostel_managers enable row level security;
alter table universities enable row level security;
alter table campuses enable row level security;
alter table hostels enable row level security;
alter table hostel_photos enable row level security;
alter table room_categories enable row level security;
alter table room_inventory enable row level security;
alter table reservations enable row level security;
alter table reservation_extensions enable row level security;
alter table bookings enable row level security;
alter table payments enable row level security;
alter table payment_events enable row level security;
alter table ledger_entries enable row level security;
alter table manager_compensations enable row level security;
alter table hostel_settlements enable row level security;
alter table ambassadors enable row level security;
alter table referrals enable row level security;
alter table ambassador_commissions enable row level security;
alter table notifications enable row level security;
alter table message_threads enable row level security;
alter table messages enable row level security;
alter table support_tickets enable row level security;
alter table ticket_events enable row level security;
alter table refunds enable row level security;
alter table reviews enable row level security;
alter table audit_logs enable row level security;
alter table platform_settings enable row level security;
alter table reference_sequences enable row level security;

-- ---------------------------------------------------------------------------
-- Settlement linkage: a booking is settled once, as part of one settlement run.
-- Added after the initial tables so existing installs can apply it with
-- `alter table ... add column if not exists` (idempotent).
-- ---------------------------------------------------------------------------
alter table bookings add column if not exists settlement_id uuid;
create index if not exists bookings_settlement_idx on bookings (settlement_id) where settlement_id is not null;
