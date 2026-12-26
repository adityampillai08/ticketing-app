-- Phase 1: schema, constraints, reserve_seat, permissions

create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists pgcrypto with schema extensions;

create type public.booking_status as enum ('HELD', 'CONFIRMED', 'EXPIRED', 'CANCELLED');
create type public.payment_status as enum ('captured', 'refund_pending', 'refunded', 'refund_failed');
create type public.app_role as enum ('attendee', 'volunteer', 'admin');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue text not null,
  starts_at timestamptz not null default (now() + interval '30 days'),
  capacity integer not null default 100 check (capacity between 1 and 100),
  price_paise integer not null default 19900 check (price_paise >= 100),
  hold_seconds integer not null default 300 check (hold_seconds > 0),
  created_at timestamptz not null default now()
);

insert into public.events (id, name, venue)
values ('00000000-0000-0000-0000-000000000001', 'Afterglow ''27', 'College Auditorium');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  avatar_url text,
  role public.app_role not null default 'attendee',
  created_at timestamptz not null default now()
);

create table public.staff_emails (
  email text primary key check (email = lower(email)),
  role public.app_role not null check (role <> 'attendee'),
  created_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat_no integer not null check (seat_no between 1 and 100),
  status public.booking_status not null default 'HELD',
  expires_at timestamptz not null,
  razorpay_order_id text unique,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create unique index bookings_active_seat_idx on public.bookings (event_id, seat_no)
  where status in ('HELD', 'CONFIRMED');
create unique index bookings_active_user_idx on public.bookings (event_id, user_id)
  where status in ('HELD', 'CONFIRMED');

create table public.payments (
  razorpay_payment_id text primary key,
  razorpay_order_id text not null,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  amount_paise integer not null check (amount_paise >= 0),
  status public.payment_status not null default 'captured',
  refund_id text,
  created_at timestamptz not null default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  event_id text primary key,
  type text not null,
  payload jsonb not null,
  processed_at timestamptz,  -- stays empty until the work has succeeded
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  booking_id uuid references public.bookings(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

-- Every new login gets a profile. bookings.user_id points at it.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (
    new.id,
    lower(new.email),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(
      (select s.role from public.staff_emails s
        where s.email = lower(new.email) and new.email_confirmed_at is not null),
      'attendee')
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profiles for accounts that already exist
insert into public.profiles (id, email)
select id, lower(email) from auth.users where email is not null
on conflict do nothing;

create function public.reserve_seat(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_booking public.bookings%rowtype;
  v_now timestamptz;
  v_seat integer;
  v_resumed boolean := true;
begin
  -- 1. Lock the event row, so seat changes happen one at a time
  select * into v_event from public.events
   where id = '00000000-0000-0000-0000-000000000001' for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Event not found');
  end if;
  v_now := clock_timestamp();  -- read after any wait for the lock

  -- 2. Release stale holds
  update public.bookings set status = 'EXPIRED'
   where event_id = v_event.id and status = 'HELD' and expires_at <= v_now;

  -- 3. Return the user's active booking if there is one
  select * into v_booking from public.bookings
   where event_id = v_event.id and user_id = p_user_id and status in ('HELD', 'CONFIRMED');

  if not found then
    -- 4. At most 5 holds an hour
    if (select count(*) from public.bookings
         where user_id = p_user_id and created_at > v_now - interval '1 hour') >= 5 then
      return jsonb_build_object('success', false, 'error', 'Too many attempts');
    end if;

    -- 5. Lowest free seat
    select s into v_seat from generate_series(1, v_event.capacity) as s
     where not exists (select 1 from public.bookings b
                        where b.event_id = v_event.id and b.seat_no = s
                          and b.status in ('HELD', 'CONFIRMED'))
     order by s limit 1;
    if v_seat is null then
      return jsonb_build_object('success', false, 'error', 'Sold out');
    end if;

    -- 6. Hold it
    insert into public.bookings (event_id, user_id, seat_no, expires_at)
    values (v_event.id, p_user_id, v_seat, v_now + make_interval(secs => v_event.hold_seconds))
    returning * into v_booking;
    v_resumed := false;
  end if;

  return jsonb_build_object('success', true, 'booking_id', v_booking.id, 'seat_no', v_booking.seat_no,
    'status', v_booking.status, 'expires_at', v_booking.expires_at, 'resumed', v_resumed);
end;
$$;

-- Permissions: only server code (service_role) may run reserve_seat
revoke execute on function public.reserve_seat(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.reserve_seat(uuid) to service_role;
grant select on public.events to anon, authenticated;
grant select on public.profiles, public.bookings, public.payments, public.tickets to authenticated;

alter table public.events enable row level security;
alter table public.profiles enable row level security;
alter table public.staff_emails enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.tickets enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_log enable row level security;

create policy "view events" on public.events for select using (true);
create policy "view own profile" on public.profiles for select using (auth.uid() = id);
create policy "view own bookings" on public.bookings for select using (auth.uid() = user_id);
create policy "view own payments" on public.payments for select using (
  exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = auth.uid()));
create policy "view own tickets" on public.tickets for select using (
  exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = auth.uid()));
