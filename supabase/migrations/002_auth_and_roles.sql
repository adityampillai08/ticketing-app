-- Phase 2: keep the profile and role up to date at every sign-in

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.app_role;
begin
  -- Staff role only for a verified email on the staff list
  select s.role into v_role from public.staff_emails s
   where s.email = lower(new.email) and new.email_confirmed_at is not null;

  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (new.id, lower(new.email),
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'avatar_url',
          coalesce(v_role, 'attendee'))
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        avatar_url = excluded.avatar_url,
        role = excluded.role;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert or update on auth.users
  for each row execute function public.handle_new_user();