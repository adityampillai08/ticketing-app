-- Phase 2 Migration: Auth profiles, role synchronization from staff_emails, and security policies

-- Add role column to profiles table if not exists
alter table profiles add column if not exists role text not null default 'attendee';

-- Function to handle profile creation and role synchronization on sign-in / user upsert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
declare
    v_role staff_role;
begin
    -- Check if user's email exists in staff_emails table
    select role into v_role
    from staff_emails
    where email = lower(new.email);

    -- If found in staff_emails, use that role; otherwise default to 'attendee'
    if v_role is null then
        v_role := 'attendee';
    end if;

    -- Upsert profile with email, full name, avatar, and synced role
    insert into public.profiles (id, email, full_name, avatar_url, role)
    values (
        new.id,
        new.email,
        new.raw_user_meta_data->>'full_name',
        new.raw_user_meta_data->>'avatar_url',
        v_role::text
    )
    on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, profiles.full_name),
        avatar_url = coalesce(excluded.avatar_url, profiles.avatar_url),
        role = v_role::text; -- Role sync at every sign-in (demotes removed staff back to attendee)

    return new;
end;
$$;

-- Trigger on auth.users to sync profile and role on insert or update (sign-in)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert or update on auth.users
    for each row execute function public.handle_new_user();

-- Security rule: Users must NOT be able to change their own role in profiles
create or replace function public.prevent_role_tampering()
trigger
language plpgsql
as $$
begin
    -- If role is being changed by a non-service_role (e.g. authenticated user updating their profile)
    if old.role is distinct from new.role then
        -- Check if current execution is using service role key
        if auth.role() = 'authenticated' then
            raise exception 'Users are not allowed to modify their own role.';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists prevent_role_tampering_trigger on public.profiles;
create trigger prevent_role_tampering_trigger
    before update on public.profiles
    for each row execute function public.prevent_role_tampering();

-- RLS Policies for profiles and staff_emails
create policy "Users can update own profile except role" on profiles
    for update using (auth.uid() = id)
    with check (auth.uid() = id);

create policy "Staff emails viewable by authenticated admin/volunteer" on staff_emails
    for select using (
        exists (
            select 1 from profiles p
            where p.id = auth.uid() and p.role in ('admin', 'volunteer')
        )
    );
