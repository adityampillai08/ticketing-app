-- Demo tools. Server only. The API checks the admin role and DEMO_MODE.

create or replace function public.fill_seats() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_user uuid;
  v_seat integer;
  v_free integer;
  v_added integer := 0;
begin
  select * into v_event from public.events
   where id = '00000000-0000-0000-0000-000000000001' for update;
  update public.bookings set status = 'EXPIRED'
   where event_id = v_event.id and status = 'HELD' and expires_at <= clock_timestamp();
  select v_event.capacity - count(*) into v_free from public.bookings
   where event_id = v_event.id and status in ('HELD', 'CONFIRMED');

  -- Filler accounts hold seats until only 2 are free
  for v_user in
    select p.id from public.profiles p
     where p.email like 'filler-%@demo.local'
       and not exists (select 1 from public.bookings b where b.event_id = v_event.id
                        and b.user_id = p.id and b.status in ('HELD', 'CONFIRMED'))
  loop
    exit when v_free <= 2;
    select s into v_seat from generate_series(1, v_event.capacity) as s
     where not exists (select 1 from public.bookings b where b.event_id = v_event.id
                        and b.seat_no = s and b.status in ('HELD', 'CONFIRMED'))
     order by s limit 1;
    insert into public.bookings (event_id, user_id, seat_no, expires_at)
    values (v_event.id, v_user, v_seat, clock_timestamp() + interval '1 day');
    v_free := v_free - 1;
    v_added := v_added + 1;
  end loop;
  return jsonb_build_object('added', v_added, 'free', v_free);
end;
$$;

create or replace function public.set_hold(p_seconds integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_seconds not in (60, 300) then
    raise exception 'Hold must be 60 or 300 seconds';
  end if;
  update public.events set hold_seconds = p_seconds
   where id = '00000000-0000-0000-0000-000000000001';
end;
$$;

create or replace function public.reset_demo_data() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_deleted integer;
begin
  perform 1 from public.events
   where id = '00000000-0000-0000-0000-000000000001' for update;

  -- Deleting a booking deletes its payments too, so only delete ones with none
  delete from public.bookings b using public.profiles p
   where p.id = b.user_id and p.email like '%@demo.local'
     and not exists (select 1 from public.payments x where x.booking_id = b.id);
  get diagnostics v_deleted = row_count;

  -- Demo bookings with payments are kept, only cancelled
  update public.bookings b set status = 'CANCELLED' from public.profiles p
   where p.id = b.user_id and p.email like '%@demo.local'
     and b.status in ('HELD', 'CONFIRMED');

  perform public.set_hold(300);
  return jsonb_build_object('deleted', v_deleted);
end;
$$;

revoke execute on function public.fill_seats() from public, anon, authenticated;
revoke execute on function public.set_hold(integer) from public, anon, authenticated;
revoke execute on function public.reset_demo_data() from public, anon, authenticated;
grant execute on function public.fill_seats() to service_role;
grant execute on function public.set_hold(integer) to service_role;
grant execute on function public.reset_demo_data() to service_role;
