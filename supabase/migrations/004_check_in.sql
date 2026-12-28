-- Phase 5 & 6: check_in function for gate validation
-- Only admits tickets whose booking is CONFIRMED
-- Uses atomic UPDATE to ensure only one scan succeeds, even under concurrency

create or replace function public.check_in(p_token text, p_staff_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket_id uuid;
  v_booking_id uuid;
  v_seat_no integer;
  v_checked_in_at timestamptz;
  v_checked_in_by uuid;
  v_staff_email text;
  v_user_name text;
  v_user_email text;
  v_booking_status public.booking_status;
begin
  -- 1. Try atomic check-in: update only if checked_in_at is NULL AND booking is CONFIRMED
  -- This handles the two-scan-same-moment case: only one UPDATE can succeed
  update public.tickets t
     set checked_in_at = clock_timestamp(),
         checked_in_by = p_staff_id
  from public.bookings b
  where t.token = p_token and t.checked_in_at is null
    and b.id = t.booking_id and b.status = 'CONFIRMED'
  returning t.id, t.booking_id, t.checked_in_at
    into v_ticket_id, v_booking_id, v_checked_in_at;

  -- 2. Successful check-in (admitted once)
  if v_ticket_id is not null then
    select b.seat_no, p.full_name, p.email
      into v_seat_no, v_user_name, v_user_email
      from public.bookings b
      join public.profiles p on p.id = b.user_id
     where b.id = v_booking_id;

    insert into public.audit_log (actor_id, action, booking_id, reason)
    values (p_staff_id, 'ticket_checked_in', v_booking_id, 'gate_scan');

    return jsonb_build_object(
      'status', 'admitted',
      'message', 'Ticket valid - Admitted',
      'seat_no', v_seat_no,
      'attendee_name', coalesce(v_user_name, v_user_email),
      'checked_in_at', v_checked_in_at
    );
  end if;

  -- 3. Check why update failed (already checked in, wrong booking status, or doesn't exist)
  select t.checked_in_at, t.checked_in_by, b.seat_no, b.status, p.email
    into v_checked_in_at, v_checked_in_by, v_seat_no, v_booking_status, v_user_email
    from public.tickets t
    join public.bookings b on b.id = t.booking_id
    join public.profiles p on p.id = b.user_id
   where t.token = p_token;

  -- 3a. Already checked in - report details
  if v_checked_in_at is not null then
    select email into v_staff_email from public.profiles where id = v_checked_in_by;
    return jsonb_build_object(
      'status', 'already_used',
      'message', 'Ticket already checked in',
      'seat_no', v_seat_no,
      'checked_in_at', v_checked_in_at,
      'checked_in_by', coalesce(v_staff_email, 'Unknown staff')
    );
  end if;

  -- 3b. Token exists but booking is not CONFIRMED (cancelled, expired, held)
  if v_seat_no is not null and v_booking_status <> 'CONFIRMED' then
    return jsonb_build_object(
      'status', 'invalid',
      'message', 'Ticket not checked in (booking not confirmed)'
    );
  end if;

  -- 4. Token not found
  return jsonb_build_object(
    'status', 'invalid',
    'message', 'Not a valid ticket'
  );
end;
$$;

-- Permissions: revoke from public/anon/authenticated, grant only to service_role
revoke execute on function public.check_in(text, uuid) from public, anon, authenticated;
grant execute on function public.check_in(text, uuid) to service_role;