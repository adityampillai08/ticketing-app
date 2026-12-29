-- Phase 4: Refund handling
-- Callers must treat the payment as good only when payment_status = 'captured'.
-- Always send the same Razorpay idempotency key for a payment, so a retry cannot pay twice.

-- Function to "lock" a payment for refund - only one caller at a time may claim it
create or replace function public.prepare_refund(p_payment_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only mark if it is currently 'refund_pending' and has no refund_id yet
  update public.payments
     set refund_id = 'INITIATED'
   where razorpay_payment_id = p_payment_id
     and status = 'refund_pending'
     and refund_id is null;
  return found;
end;
$$;

-- Function to claim a refund in the database before calling Razorpay
-- Returns true if the refund was successfully claimed (locked)
create or replace function public.claim_refund(p_payment_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  -- Try to set refund_claimed_at to claim the refund
  -- This is idempotent - if already claimed, found will be false on second call
  update public.payments
     set refund_claimed_at = now()
   where razorpay_payment_id = p_payment_id
     and status = 'refund_pending'
     and refund_claimed_at is null;
  return found;
end;
$$;

-- Function to release a refund claim (reset for retry)
create or replace function public.release_refund_claim(p_payment_id text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  -- Reset the claim if it's old enough (5 minutes)
  update public.payments
     set refund_claimed_at = null
   where razorpay_payment_id = p_payment_id
     and refund_claimed_at < now() - interval '5 minutes';
  return true;
end;
$$;

-- Refund API route would call Razorpay with:
-- POST /v1/payments/{payment_id}/refund
-- Header: X-Refund-Idempotency: {payment_id} (or custom 10+ char key)
-- The idempotency key ensures a retry cannot pay twice

revoke execute on function public.prepare_refund(text) from public, anon, authenticated;
revoke execute on function public.claim_refund(text) from public, anon, authenticated;
revoke execute on function public.release_refund_claim(text) from public, anon, authenticated;
grant execute on function public.prepare_refund(text) to service_role;
grant execute on function public.claim_refund(text) to service_role;
grant execute on function public.release_refund_claim(text) to service_role;
