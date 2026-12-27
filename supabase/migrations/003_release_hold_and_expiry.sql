create or replace function public.release_hold(p_user_id uuid, p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking_id uuid;
begin
  perform 1 from public.events where id = p_event_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Event not found');
  end if;

  update public.bookings set status = 'CANCELLED'
   where event_id = p_event_id and user_id = p_user_id and status = 'HELD'
  returning id into v_booking_id;

  if v_booking_id is null then
    return jsonb_build_object('success', false, 'error', 'No active hold to release');
  end if;

  insert into public.audit_log (actor_id, action, booking_id, reason)
  values (p_user_id, 'hold_released', v_booking_id, 'user_initiated');

  return jsonb_build_object('success', true, 'message', 'Hold released');
end;
$$;

create or replace function public.expire_holds() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings
  set status = 'EXPIRED'
  where status = 'HELD' and expires_at <= now();
end;
$$;

revoke execute on function public.release_hold(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.expire_holds() from public, anon, authenticated;
grant execute on function public.release_hold(uuid, uuid) to service_role;
grant execute on function public.expire_holds() to service_role;

select cron.schedule('expire-holds', '* * * * *', 'select public.expire_holds()');