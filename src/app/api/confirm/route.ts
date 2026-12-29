import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';
import { serviceClient } from '@/lib/supabase-server';
import { verifyBrowserSignature, realRazorpayClient, paymentIsGood } from '@/lib/razorpay';
import { settlePayment, processRefunds } from '@/lib/payments';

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

  // 2. Fetch payment from Razorpay and verify captured status
  const razorpay = realRazorpayClient();
  const payment = await razorpay.fetchPayment(paymentId);

  if (!paymentIsGood(payment, orderId, Number(amount))) {
    return NextResponse.json({ success: false, error: 'Payment not captured or mismatch' }, { status: 400 });
  }

  // 3. Call settlePayment to confirm booking atomically
  const db = serviceClient();
  const confirmed = await settlePayment(db, {
    id: paymentId,
    order_id: orderId,
    amount: Number(amount),
    status: payment.status
  });

  if (!confirmed) {
    return NextResponse.json({ success: false, error: 'Payment not captured or mismatch' }, { status: 400 });
  }

  // 4. Process any pending refunds for this payment
  await processRefunds(db, razorpay);

  return NextResponse.json({ success: true, bookingId: confirmed.booking_id, paymentStatus: confirmed.payment_status }, { status: 200 });
}
