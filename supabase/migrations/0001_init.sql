-- ---------------------------------------------------------------------------
-- Student hostel reservation research platform
-- Migration 0001: initial schema
--
-- Target: PostgreSQL 13+ (Supabase, Neon, RDS or a local PostgreSQL server).
-- The same file is applied automatically by the application on startup
-- (see lib/db.ts) and can also be run by hand in the Supabase SQL editor.
-- ---------------------------------------------------------------------------

create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Administrator accounts and sessions
-- Passwords are never stored in plaintext: they are scrypt hashes produced by
-- scripts/create-admin.mjs / the admin API (format: scrypt$N$r$p$salt$hash).
-- ---------------------------------------------------------------------------
create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  role text not null default 'admin',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login_at timestamptz,
  constraint admin_users_email_key unique (email),
  constraint admin_users_role_check check (role in ('admin', 'analyst'))
);

create table if not exists admin_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references admin_users(id) on delete cascade,
  token_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint admin_sessions_token_key unique (token_hash)
);
create index if not exists admin_sessions_user_idx on admin_sessions (user_id);
create index if not exists admin_sessions_expiry_idx on admin_sessions (expires_at);

create table if not exists admin_audit_log (
  id bigserial primary key,
  actor_id uuid references admin_users(id) on delete set null,
  actor_email text,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on admin_audit_log (created_at desc);

-- Simple persistent throttle for sign-in attempts (email + hashed IP).
create table if not exists auth_throttle (
  bucket text primary key,
  attempts integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);

-- Throttle for public survey submissions, keyed by a salted hash of the IP.
create table if not exists request_throttle (
  bucket text primary key,
  attempts integer not null default 0,
  window_start timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Student responses
-- One row per submitted student questionnaire. All questionnaire fields are
-- stored as dedicated columns; array fields use text[] and the rating matrix
-- uses jsonb keyed by factor.
-- ---------------------------------------------------------------------------
create table if not exists student_responses (
  id uuid primary key default gen_random_uuid(),
  respondent_reference text not null,
  location text not null,
  institution text not null,
  educational_status text not null,
  universities_applied_to text[] not null,
  universities_applied_to_other text,
  programme text not null,
  accommodation_secured text not null,
  accommodation_search_method text not null,
  accommodation_search_method_other text,
  accommodation_challenges text not null,
  prior_accommodation_difficulty text not null,
  travelled_without_accommodation text not null,
  hostel_selection_priorities jsonb not null,
  platform_interest text not null,
  pre_admission_reservation_interest text not null,
  expected_hostel_information text[] not null,
  expected_hostel_information_other text,
  confidence_in_verified_information text not null,
  platform_communication_preference text not null,
  preferred_package text not null,
  price_affordability text not null,
  willingness_to_pay text not null,
  maximum_monthly_reservation_price numeric(12,2) not null,
  trust_requirements text not null,
  distrust_concerns text not null,
  receipt_expectation text not null,
  reminder_preference text not null,
  extension_interest text not null,
  additional_features text,
  client_token text not null,
  answers_hash text not null,
  created_at timestamptz not null default now(),
  constraint student_responses_reference_key unique (respondent_reference),
  constraint student_responses_client_token_key unique (client_token),
  constraint student_responses_location_check check (location in ('atu', 'ug_city')),
  constraint student_responses_institution_check check (institution in ('atu', 'ug')),
  constraint student_responses_status_check check (
    educational_status in ('awaiting_admission', 'admitted_not_enrolled', 'currently_enrolled', 'planning_to_apply', 'other')
  ),
  constraint student_responses_secured_check check (accommodation_secured in ('yes', 'no', 'still_searching')),
  constraint student_responses_search_check check (
    accommodation_search_method in ('friends_family', 'social_media', 'university_recommendation', 'hostel_agents', 'physical_visits', 'online_platforms', 'other')
  ),
  constraint student_responses_prior_difficulty_check check (prior_accommodation_difficulty in ('yes', 'no')),
  constraint student_responses_travelled_check check (travelled_without_accommodation in ('yes', 'no')),
  constraint student_responses_interest_check check (
    platform_interest in ('definitely', 'probably', 'unsure', 'probably_not', 'definitely_not')
  ),
  constraint student_responses_pre_admission_check check (pre_admission_reservation_interest in ('yes', 'no', 'unsure')),
  constraint student_responses_confidence_check check (confidence_in_verified_information in ('yes', 'no', 'unsure')),
  constraint student_responses_comm_check check (platform_communication_preference in ('yes', 'no', 'no_preference')),
  constraint student_responses_package_check check (preferred_package in ('1_week', '2_weeks', '1_month', 'none')),
  constraint student_responses_affordability_check check (
    price_affordability in ('very_affordable', 'affordable', 'neither', 'expensive', 'very_expensive')
  ),
  constraint student_responses_wtp_check check (
    willingness_to_pay in ('definitely', 'probably', 'unsure', 'probably_not', 'definitely_not')
  ),
  constraint student_responses_max_price_check check (maximum_monthly_reservation_price >= 0),
  constraint student_responses_receipt_check check (receipt_expectation in ('yes', 'no')),
  constraint student_responses_reminder_check check (reminder_preference in ('yes', 'no')),
  constraint student_responses_extension_check check (extension_interest in ('yes', 'no', 'depends_on_cost')),
  constraint student_responses_programme_len check (char_length(programme) between 1 and 120),
  constraint student_responses_challenges_len check (char_length(accommodation_challenges) between 1 and 1200),
  constraint student_responses_trust_len check (char_length(trust_requirements) between 1 and 1200),
  constraint student_responses_distrust_len check (char_length(distrust_concerns) between 1 and 1200),
  constraint student_responses_features_len check (additional_features is null or char_length(additional_features) <= 1200)
);

create index if not exists student_responses_created_idx on student_responses (created_at desc);
create index if not exists student_responses_location_idx on student_responses (location);
create index if not exists student_responses_status_idx on student_responses (educational_status);
create index if not exists student_responses_package_idx on student_responses (preferred_package);
create index if not exists student_responses_wtp_idx on student_responses (willingness_to_pay);
create index if not exists student_responses_hash_idx on student_responses (answers_hash, created_at desc);
create index if not exists student_responses_interest_idx on student_responses (platform_interest);

-- ---------------------------------------------------------------------------
-- Hostel manager responses
-- ---------------------------------------------------------------------------
create table if not exists hostel_manager_responses (
  id uuid primary key default gen_random_uuid(),
  respondent_reference text not null,
  location text not null,
  hostel_name text not null,
  hostel_location text not null,
  student_population_served text not null,
  number_of_rooms integer not null,
  room_categories text not null,
  accommodation_prices text not null,
  rooms_available integer not null,
  student_discovery_methods text not null,
  enquiry_period text not null,
  pre_admission_enquiries text not null,
  operational_challenges text not null,
  failed_enquiries text not null,
  platform_interest text not null,
  pre_admission_reservation_willingness text not null,
  maximum_commitment_period text not null,
  willingness_to_accept_140 text not null,
  compensation_adequacy text not null,
  reservation_slots integer not null,
  allocation_preference text not null,
  commitment_conditions text not null,
  dashboard_interest text not null,
  notification_preference text not null,
  reservation_honouring_agreement text not null,
  accommodation_commission_willingness text not null,
  additional_concerns text,
  client_token text not null,
  answers_hash text not null,
  created_at timestamptz not null default now(),
  constraint manager_responses_reference_key unique (respondent_reference),
  constraint manager_responses_client_token_key unique (client_token),
  constraint manager_responses_location_check check (location in ('atu', 'ug_city')),
  constraint manager_responses_rooms_check check (number_of_rooms >= 0 and number_of_rooms <= 10000),
  constraint manager_responses_available_check check (rooms_available >= 0 and rooms_available <= 10000),
  constraint manager_responses_slots_check check (reservation_slots >= 0 and reservation_slots <= 10000),
  constraint manager_responses_pre_admission_check check (pre_admission_enquiries in ('yes', 'no', 'unsure')),
  constraint manager_responses_interest_check check (platform_interest in ('yes', 'no', 'unsure')),
  constraint manager_responses_willingness_check check (
    pre_admission_reservation_willingness in ('yes', 'no', 'depends_on_conditions')
  ),
  constraint manager_responses_commitment_check check (
    maximum_commitment_period in ('1_week', '2_weeks', '1_month', 'only_after_admission')
  ),
  constraint manager_responses_accept_check check (willingness_to_accept_140 in ('yes', 'no', 'depends_on_room')),
  constraint manager_responses_adequacy_check check (
    compensation_adequacy in ('yes', 'no', 'depends_on_demand', 'depends_on_room')
  ),
  constraint manager_responses_allocation_check check (allocation_preference in ('specific_rooms', 'room_category', 'either')),
  constraint manager_responses_dashboard_check check (dashboard_interest in ('yes', 'no', 'unsure')),
  constraint manager_responses_notification_check check (notification_preference in ('yes', 'no', 'unsure')),
  constraint manager_responses_honour_check check (reservation_honouring_agreement in ('yes', 'no', 'depends_on_conditions')),
  constraint manager_responses_commission_check check (
    accommodation_commission_willingness in ('yes', 'no', 'depends_on_rate', 'unsure')
  ),
  constraint manager_responses_name_len check (char_length(hostel_name) between 1 and 120),
  constraint manager_responses_concerns_len check (additional_concerns is null or char_length(additional_concerns) <= 1200)
);

create index if not exists manager_responses_created_idx on hostel_manager_responses (created_at desc);
create index if not exists manager_responses_location_idx on hostel_manager_responses (location);
create index if not exists manager_responses_interest_idx on hostel_manager_responses (platform_interest);
create index if not exists manager_responses_accept_idx on hostel_manager_responses (willingness_to_accept_140);
create index if not exists manager_responses_commitment_idx on hostel_manager_responses (maximum_commitment_period);
create index if not exists manager_responses_hash_idx on hostel_manager_responses (answers_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- Access control notes (apply when the database is managed by Supabase):
-- Rows contain research data and must not be readable with the public anon key.
-- The application talks to the database from the server only, using the
-- service/database connection string. Enable RLS as a second line of defence:
-- ---------------------------------------------------------------------------
alter table student_responses enable row level security;
alter table hostel_manager_responses enable row level security;
alter table admin_users enable row level security;
alter table admin_sessions enable row level security;
alter table admin_audit_log enable row level security;
alter table auth_throttle enable row level security;
alter table request_throttle enable row level security;

-- No policies are created: with RLS enabled and no policy, the anon and
-- authenticated Supabase roles cannot read or write these tables at all.
-- The server connection (table owner / service role) continues to work.
