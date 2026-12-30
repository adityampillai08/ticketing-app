// Payment logic. The database and Razorpay client are passed in, so tests can fake Razorpay.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RazorpayClient } from './razorpay';

type Payment = { id: string; order_id: string; amount: number; status: string };

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

// Only captured money counts. The amount is what was really paid.
export async function settlePayment(db: SupabaseClient, p: Payment) {
  if (p.status !== 'captured') return null;
  return check(await db.rpc('confirm_booking', {
    p_order_id: p.order_id, p_payment_id: p.id, p_amount_paise: p.amount,
  }));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function handleEvent(db: SupabaseClient, body: any) {
  if (body.event === 'payment.captured' || body.event === 'order.paid') {
    await settlePayment(db, body.payload.payment.entity);
  } else if (body.event === 'refund.processed' || body.event === 'refund.failed') {
    const refund = body.payload.refund.entity;
    const status = body.event === 'refund.processed' ? 'refunded' : 'refund_failed';
    check(await db.from('payments').update({ status, refund_id: refund.id })
      .eq('razorpay_payment_id', refund.payment_id).neq('status', 'refunded'));
  }
  // payment.failed: no money was taken and the seat stays held
}

export async function processRefunds(db: SupabaseClient, rz: RazorpayClient) {
  const rows = check(await db.from('payments').select('razorpay_payment_id')
    .eq('status', 'refund_pending').is('refund_id', null)) ?? [];
  for (const { razorpay_payment_id: id } of rows) {
    // Only one caller may claim. A failed call can be claimed again after 5 minutes.
    if (!check(await db.rpc('prepare_refund', { p_payment_id: id }))) continue;
    try {
      const refund = await rz.refundPayment(id, id); // same key every time
      const status = refund.status === 'processed' ? 'refunded'
        : refund.status === 'failed' ? 'refund_failed' : 'refund_pending';
      check(await db.from('payments').update({ status, refund_id: refund.id })
        .eq('razorpay_payment_id', id));
    } catch (e) {
      console.error('Refund failed, will retry:', id, e);
    }
  }
}

// Finds payments we missed, for example when the tab closed and no webhook arrived
export async function reconcile(db: SupabaseClient, rz: RazorpayClient) {
  const since = new Date(Date.now() - 3 * 86400000).toISOString();
  const bookings = check(await db.from('bookings').select('razorpay_order_id')
    .not('razorpay_order_id', 'is', null).gte('created_at', since)) ?? [];
  let errors = 0;
  for (const b of bookings) {
    try {
      for (const p of await rz.fetchOrderPayments(b.razorpay_order_id)) await settlePayment(db, p);
    } catch (e) {
      errors++;
      console.error('Reconcile failed for', b.razorpay_order_id, e);
    }
  }
  await processRefunds(db, rz);
  return { checked: bookings.length, errors };
}
