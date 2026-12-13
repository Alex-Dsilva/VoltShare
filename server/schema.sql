-- Idempotent: safe to run on every start. Ids are text so seed ids like 'lst-blr-01' fit.

create table if not exists users (
  id text primary key default gen_random_uuid()::text,
  firebase_uid text unique not null,
  email text,
  full_name text,
  phone text,
  ev_model text,
  vehicle_reg text,
  upi_id text,
  is_commercial_host boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists listings (
  id text primary key default gen_random_uuid()::text,
  host_id text not null references users(id),
  title text not null,
  address text not null default '',
  latitude double precision not null,
  longitude double precision not null,
  services_offered text not null
    check (services_offered in ('CHARGING_ONLY', 'PARKING_ONLY', 'PARKING_AND_CHARGING')),
  charging_price_per_hr int not null default 0,
  parking_price_per_hr int not null default 0,
  socket_type text not null default '16A Heavy Duty',
  status text not null default 'UNVERIFIED',
  verification_badge text not null default 'UNVERIFIED_PUBLIC',
  reliability_score double precision not null default 1.0,
  photo_url text,
  available boolean not null default true,
  last_pinged_at timestamptz,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists listings_lat_lng_idx on listings (latitude, longitude);
-- Flat price of the 8-12 hour overnight pass in paise; 0 means the place does not offer it.
alter table listings add column if not exists overnight_price_per_night int not null default 0;

create table if not exists bookings (
  id text primary key default gen_random_uuid()::text,
  driver_id text not null references users(id),
  listing_id text not null references listings(id),
  service_selected text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  duration_hours double precision not null,
  vehicle_reg text,
  amount_paise int not null,
  convenience_fee_paise int not null default 1000,
  expected_travel_percent double precision,
  target_soc_percent double precision,
  range_data_consent boolean not null default false,
  status text not null default 'CONFIRMED'
    check (status in ('CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'PENDING_APPROVAL', 'DECLINED')),
  paid_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);
-- The driver's own "I've paid" tap; the host's paid_confirmed_at stays the record.
alter table bookings add column if not exists driver_paid_at timestamptz;
create index if not exists bookings_listing_start_idx on bookings (listing_id, start_at);

create table if not exists reports (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references listings(id),
  user_id text not null references users(id),
  report_type text not null,
  is_operational boolean not null,
  is_phantom boolean not null default false,
  comment text,
  created_at timestamptz not null default now()
);
create index if not exists reports_listing_created_idx on reports (listing_id, created_at);

create table if not exists freelancer_audits (
  id text primary key default gen_random_uuid()::text,
  listing_id text not null references listings(id),
  trigger_reason text not null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'VERIFIED_WORKING', 'CONFIRMED_DOWN')),
  freelancer_name text,
  measured_voltage_v double precision,
  measured_power_kw double precision,
  calibrated_rate_paise int,
  notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists freelancer_audits_listing_idx on freelancer_audits (listing_id, status);

create table if not exists ev_range_telemetry (
  id text primary key default gen_random_uuid()::text,
  driver_id text references users(id),
  ev_model text not null,
  distance_driven_km double precision not null,
  soc_used_percent double precision not null,
  expected_travel_percent double precision,
  observed_mileage_km_per_kwh double precision,
  permission_granted boolean not null default true,
  created_at timestamptz not null default now()
);
-- ECO / NORMAL / SPORT for trips logged by the app's range learner; null for older rows.
alter table ev_range_telemetry add column if not exists drive_mode text;
create index if not exists ev_range_telemetry_model_idx on ev_range_telemetry (ev_model, drive_mode);
