-- Phase 4: confirm a paid booking, and claim refunds.
-- Callers must treat the payment as good only when payment_status = 'captured'.

alter table public.payments add column if not exists refund_claimed_at timestamptz;

create or replace function public.confirm_booking(
  p_order_id text,
  p_payment_id text,
  p_amount_paise integer
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_booking public.bookings%rowtype;
  v_payment public.payments%rowtype;
  v_now timestamptz;
  v_seat integer;
  v_problem text;
begin
  -- 1. Lock the event row, so seat changes happen one at a time
  select * into v_event from public.events
   where id = '00000000-0000-0000-0000-000000000001' for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Event not found');
  end if;
  v_now := clock_timestamp();

  select * into v_booking from public.bookings where razorpay_order_id = p_order_id;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Booking not found');
  end if;

  -- 2. Seen this payment before: change nothing, report what happened
  select * into v_payment from public.payments where razorpay_payment_id = p_payment_id;
  if found then
    return jsonb_build_object('success', v_payment.status = 'captured',
      'booking_id', v_payment.booking_id, 'payment_status', v_payment.status);
  end if;

  -- 3. Release other people's stale holds (not the booking being paid for)
  update public.bookings set status = 'EXPIRED'
   where event_id = v_event.id and status = 'HELD'
     and expires_at <= v_now and id <> v_booking.id;
  select * into v_booking from public.bookings where id = v_booking.id;

  -- 4. Decide
  if p_amount_paise is distinct from v_event.price_paise then
    v_problem := 'Amount mismatch';
  elsif v_booking.status = 'CONFIRMED' then
    v_problem := 'Duplicate payment';
  elsif exists (select 1 from public.bookings
                 where event_id = v_event.id and user_id = v_booking.user_id
                   and status = 'CONFIRMED') then
    v_problem := 'Already has a ticket';
  elsif v_booking.status <> 'HELD' then
    -- Late payment. A newer unpaid hold by the same user gives way to this one.
    update public.bookings set status = 'CANCELLED'
     where event_id = v_event.id and user_id = v_booking.user_id and status = 'HELD';

    select s into v_seat from generate_series(1, v_event.capacity) as s
     where not exists (select 1 from public.bookings b
                        where b.event_id = v_event.id and b.seat_no = s
                          and b.status in ('HELD', 'CONFIRMED'))
     order by s limit 1;
    if v_seat is null then
      v_problem := 'Sold out';
    end if;
  end if;

  -- 5. Cannot give a seat: record the money and mark it for refund
  if v_problem is not null then
    insert into public.payments (razorpay_payment_id, razorpay_order_id, booking_id, amount_paise, status)
    values (p_payment_id, p_order_id, v_booking.id, coalesce(p_amount_paise, 0), 'refund_pending');
    insert into public.audit_log (actor_id, action, booking_id, reason)
    values (v_booking.user_id, 'refund_needed', v_booking.id, v_problem);
    return jsonb_build_object('success', false, 'error', v_problem,
      'booking_id', v_booking.id, 'payment_status', 'refund_pending');
  end if;

  -- 6. Confirm (v_seat is set only for a recovered booking)
  update public.bookings
     set status = 'CONFIRMED', seat_no = coalesce(v_seat, seat_no), confirmed_at = v_now
   where id = v_booking.id;
  insert into public.payments (razorpay_payment_id, razorpay_order_id, booking_id, amount_paise, status)
  values (p_payment_id, p_order_id, v_booking.id, p_amount_paise, 'captured');
  insert into public.tickets (booking_id) values (v_booking.id);
  insert into public.audit_log (actor_id, action, booking_id, reason)
  values (v_booking.user_id, 'booking_confirmed', v_booking.id,
          case when v_seat is null then 'Payment success' else 'Late payment, seat recovered' end);

  return jsonb_build_object('success', true,
    'booking_id', v_booking.id, 'payment_status', 'captured');
end;
$$;

-- One caller at a time may refund. If it fails, the claim expires and can be retried.
-- Always send the same Razorpay idempotency key for a payment, so a retry cannot pay twice.
create or replace function public.prepare_refund(p_payment_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.payments set refund_claimed_at = now()
   where razorpay_payment_id = p_payment_id
     and status = 'refund_pending'
     and refund_id is null
     and (refund_claimed_at is null or refund_claimed_at < now() - interval '5 minutes');
  return found;
end;
$$;

revoke execute on function public.confirm_booking(text, text, integer) from public, anon, authenticated;
revoke execute on function public.prepare_refund(text) from public, anon, authenticated;
grant execute on function public.confirm_booking(text, text, integer) to service_role;
grant execute on function public.prepare_refund(text) to service_role;
