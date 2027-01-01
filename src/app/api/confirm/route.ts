import { NextResponse } from 'next/server';
import { sessionClient, serviceClient } from '@/lib/supabase-server';
import { realRazorpayClient, verifyBrowserSignature } from '@/lib/razorpay';
import { settlePayment, processRefunds } from '@/lib/payments';

export async function POST(request: Request) {
  const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(401, 'Please log in');
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return fail(503, 'Payments are not set up yet');

  const { orderId, paymentId, signature } = await request.json().catch(() => ({}));
  if (![orderId, paymentId, signature].every((v) => typeof v === 'string' && v)) {
    return fail(400, 'Missing payment details');
  }

  // The order must be one we saved for this user
  const db = serviceClient();
  const { data: booking } = await db.from('bookings').select('razorpay_order_id')
    .eq('user_id', user.id).eq('razorpay_order_id', orderId).maybeSingle();
  if (!booking) return fail(404, 'Unknown order');
  if (!verifyBrowserSignature(booking.razorpay_order_id, paymentId, signature, secret)) {
    return fail(400, 'Invalid payment signature');
  }

  try {
    const razorpay = realRazorpayClient();
    // Status and amount come from Razorpay, never from the browser
    const payment = await razorpay.fetchPayment(paymentId);
    if (payment.order_id !== booking.razorpay_order_id) return fail(400, 'Payment does not match the order');

    const result = await settlePayment(db, payment);
    if (!result) return fail(202, 'Payment is still processing. Check your ticket in a few minutes.');

    try { await processRefunds(db, razorpay); } catch (e) { console.error(e); }
    if (result.payment_status !== 'captured') {
      return fail(409, 'We could not give you a seat. Your payment will be refunded.');
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('Confirm failed:', e);
    return fail(502, 'Could not confirm yet. If money was taken, do not pay again.');
  }
}
