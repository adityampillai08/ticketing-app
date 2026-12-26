// Phase 1 Migration: Initial Schema, Constraints, and reserve_seat Function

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

-- 3. Staff emails table (the staff list - only server code can edit it)
-- plan.md: "staff_emails (email, role) is the staff list. Only server code can edit it."
-- A matching, verified email gets that role at sign-in.
create table staff_emails (
    email text primary key check (email = lower(email)),
    role staff_role not null,
    created_at timestamptz not null default now()
);

-- 4. Bookings table