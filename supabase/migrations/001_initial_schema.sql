-- Phase 1 Migration: Initial Schema, Constraints, and reserve_seat Function

-- Enable necessary extensions
create extension if not exists "pg_cron";
create extension if not exists "pg_net";

-- Enums for statuses
create type booking_status as enum ('HELD', 'CONFIRMED', 'EXPIRED', 'CANCELLED');
create type payment_status as enum ('captured', 'refund_pending', 'refunded', 'refund_failed');
create type staff_role as enum ('volunteer', 'admin');

-- 1. Events table
create table events (
    id uuid primary key default gen_random_uuid(),
    name text not null default 'Afterglow ''27',
    venue text not null default 'College Auditorium',
    starts_at timestamptz not null default (now() + interval '7 days'),
    capacity integer not null default 100 check (capacity > 0),
    price_paise integer not null default 19900 check (price_paise >= 0),
    hold_seconds integer not null default 300 check (hold_seconds > 0),
    created_at timestamptz not null default now()
);

-- Insert the single event as specified in plan.md
insert into events (id, name, venue, capacity, price_paise, hold_seconds)
values ('00000000-0000-0000-0000-000000000001', 'Afterglow ''27', 'College Auditorium', 100, 19900, 300);

-- 2. Profiles table (linked to auth.users)
create table profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text not null unique,
    full_name text,
    avatar_url text,
    created_at timestamptz not null default now()
);

-- 3. Staff list table
create table staff (
    email text primary key check (email = lower(email)),
    role staff_role not null,
    created_at timestamptz not null default now()
);

-- 4. Bookings table
create table bookings (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references events(id) on delete cascade,
    user_id uuid not null references profiles(id) on delete cascade,
    seat_no integer not null check (seat_no >= 1 and seat_no <= 100),
    status booking_status not null default 'HELD',
    expires_at timestamptz not null,
    razorpay_order_id text unique,
    created_at timestamptz not null default now(),
    confirmed_at timestamptz
);

-- Crucial unique constraints from plan.md
-- Unique (event_id, seat_no) where status is HELD or CONFIRMED
create unique index bookings_active_seat_idx on bookings (event_id, seat_no)
where status in ('HELD', 'CONFIRMED');

-- Unique (event_id, user_id) where status is HELD or CONFIRMED (one ticket/hold per account)
create unique index bookings_active_user_idx on bookings (event_id, user_id)
where status in ('HELD', 'CONFIRMED');

-- 5. Payments table
create table payments (
    razorpay_payment_id text primary key,
    razorpay_order_id text not null,
    booking_id uuid not null references bookings(id) on delete cascade,
    amount_paise integer not null check (amount_paise >= 0),
    status payment_status not null default 'captured',
    refund_id text,
    created_at timestamptz not null default now()
);

-- 6. Tickets table
create table tickets (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null unique references bookings(id) on delete cascade,
    token text not null unique default encode(gen_random_bytes(16), 'hex'),
    checked_in_at timestamptz,
    checked_in_by uuid references profiles(id),
    created_at timestamptz not null default now()
);

-- 7. Webhook events table for idempotency
create table webhook_events (
    event_id text primary key,
    type text not null,
    payload jsonb not null,
    processed_at timestamptz default now(),
    created_at timestamptz not null default now()
);

-- 8. Staff emails table (backup/reference)
create table staff_emails (
    email text primary key check (email = lower(email)),
    role staff_role not null,
    created_at timestamptz not null default now()
);

-- 9. Audit log table
create table audit_log (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid references profiles(id),
    action text not null,
    booking_id uuid references bookings(id),
    reason text,
    created_at timestamptz not null default now()
);

-- ==========================================
-- THE CORE DATABASE FUNCTION: reserve_seat(p_user_id)
-- ==========================================

create or replace function reserve_seat(p_user_id uuid)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_event events%rowtype;
    v_existing_booking bookings%rowtype;
    v_hold_count integer;
    v_free_seat integer;
    v_new_booking bookings%rowtype;
begin
    -- 1. Lock the event row for concurrency safety
    select * into v_event
    from events
    where id = '00000000-0000-0000-0000-000000000001'
    for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Event not found');
    end if;

    -- 2. Mark holds past expires_at as EXPIRED
    update bookings
    set status = 'EXPIRED'
    where event_id = v_event.id
      and status = 'HELD'
      and expires_at <= now();

    -- 3. If the user already has an active booking (HELD or CONFIRMED), return it
    select * into v_existing_booking
    from bookings
    where event_id = v_event.id
      and user_id = p_user_id
      and status in ('HELD', 'CONFIRMED');

    if found then
        -- If existing hold is expired (though caught above or just now), handle it
        if v_existing_booking.status = 'HELD' and v_existing_booking.expires_at <= now() then
            update bookings set status = 'EXPIRED' where id = v_existing_booking.id;
            -- fall through to get a new seat or check rate limit
        else
            return jsonb_build_object(
                'success', true,
                'booking_id', v_existing_booking.id,
                'seat_no', v_existing_booking.seat_no,
                'status', v_existing_booking.status,
                'expires_at', v_existing_booking.expires_at,
                'resumed', true
            );
        end if;
    end if;

    -- 4. Rate limit: If the user has made 5 holds in the last hour, refuse
    select count(*) into v_hold_count
    from bookings
    where user_id = p_user_id
      and created_at >= (now() - interval '1 hour');

    if v_hold_count >= 5 then
        return jsonb_build_object('success', false, 'error', 'Too many reservation attempts. Please try again later.');
    end if;

    -- 5. Pick the lowest free seat number (1 to capacity)
    -- A seat is free if it has no active HELD or CONFIRMED booking
    select s.seat_no into v_free_seat
    from generate_series(1, v_event.capacity) as s(seat_no)
    where not exists (
        select 1 from bookings b
        where b.event_id = v_event.id
          and b.seat_no = s.seat_no
          and b.status in ('HELD', 'CONFIRMED')
    )
    order by s.seat_no asc
    limit 1;

    if v_free_seat is null then
        return jsonb_build_object('success', false, 'error', 'Sold out');
    end if;

    -- 6. Insert HELD with expires_at = now() + hold_seconds
    insert into bookings (event_id, user_id, seat_no, status, expires_at)
    values (v_event.id, p_user_id, v_free_seat, 'HELD', now() + (v_event.hold_seconds || ' seconds')::interval)
    returning * into v_new_booking;

    return jsonb_build_object(
        'success', true,
        'booking_id', v_new_booking.id,
        'seat_no', v_new_booking.seat_no,
        'status', v_new_booking.status,
        'expires_at', v_new_booking.expires_at,
        'resumed', false
    );
end;
$$;

-- ==========================================
-- SECURITY: REVOKE PUBLIC EXECUTE ON FUNCTIONS
-- ==========================================
revoke execute on function reserve_seat(uuid) from public, anon, authenticated;

-- ==========================================
-- ROW LEVEL SECURITY (RLS)
-- ==========================================
alter table events enable row level security;
alter table profiles enable row level security;
alter table staff enable row level security;
alter table bookings enable row level security;
alter table payments enable row level security;
alter table tickets enable row level security;
alter table webhook_events enable row level security;
alter table staff_emails enable row level security;
alter table audit_log enable row level security;

-- Read-only policies for public/authenticated where appropriate, NO client writes
create policy "Anyone can view events" on events for select using (true);
create policy "Users can view own profile" on profiles for select using (auth.uid() = id);
create policy "Users can view own bookings" on bookings for select using (auth.uid() = user_id);
create policy "Users can view own payments" on payments for select using (
    exists (select 1 from bookings b where b.id = payments.booking_id and b.user_id = auth.uid())
);
create policy "Users can view own tickets" on tickets for select using (
    exists (select 1 from bookings b where b.id = tickets.booking_id and b.user_id = auth.uid())
);
