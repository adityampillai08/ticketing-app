import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';
import { serviceClient } from '@/lib/supabase-server';
import { verifyBrowserSignature, realRazorpayClient, paymentIsGood } from '@/lib/razorpay';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function POST(request: Request) {
  const { user, role } = await getUserAndRole();

  if (!user) {
    return NextResponse.json({ success: false, error: 'Please log in' }, { status: 401 });
  }

  if (role !== 'attendee' && role !== 'volunteer' && role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Access denied' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const { orderId, paymentId, signature, amount } = body;

  if (!orderId || !paymentId || !signature) {
    return NextResponse.json(
      { success: false, error: 'Missing required fields: orderId, paymentId, signature' },
      { status: 400 }
    );
  }

  // 1. Verify the browser signature
  if (!verifyBrowserSignature(orderId, paymentId, signature, process.env.RAZORPAY_KEY_SECRET!)) {
    const db = serviceClient();
    await db.from('audit_log').insert({ actor_id: user.id, action: 'invalid_signature', reason: 'Browser signature verification failed' });
    return NextResponse.json({ success: false, error: 'Invalid payment signature' }, { status: 400 });
  }

  // 2. Fetch payment from Razorpay
  const razorpay = realRazorpayClient();
  const payment = await razorpay.fetchPayment(paymentId);

  // 3. Verify payment is captured and match order/amount
  if (!paymentIsGood(payment, orderId, amount)) {
     return NextResponse.json({ success: false, error: 'Payment not captured or mismatch' }, { status: 400 });
  }

  // 4. Call confirm_booking
  const db = serviceClient();
  const { data, error } = await db.rpc('confirm_booking', {
    p_order_id: orderId,
    p_payment_id: paymentId,
    p_amount_paise: amount
  });

  if (error) return NextResponse.json({ success: false, error: 'Server error during confirmation' }, { status: 500 });

  if (!data || !data.success) {
    return NextResponse.json({ success: false, error: data?.error || 'Confirmation failed' }, { status: 400 });
  }

  return NextResponse.json({ success: true, bookingId: data.booking_id, paymentStatus: data.payment_status }, { status: 200 });
}
