import { NextResponse } from 'next/server';
import { sessionClient, serviceClient } from '@/lib/supabase-server';
import { realRazorpayClient } from '@/lib/razorpay';

export async function POST() {
  const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(401, 'Please log in');
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    return fail(503, 'Payments are not set up yet');
  }

  const db = serviceClient();
  const { data: booking, error } = await db
    .from('bookings')
    .select('id, razorpay_order_id, events(price_paise)')
    .eq('user_id', user.id).eq('status', 'HELD')
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (error) return fail(500, 'Could not read your booking');
  if (!booking) return fail(409, 'Your hold has expired. Reserve again.');

  // The price comes from the database
  const amount = (booking.events as unknown as { price_paise: number }).price_paise;
  let orderId: string | null = booking.razorpay_order_id;

  // One order per booking. Never replace it.
  if (!orderId) {
    try {
      const order = await realRazorpayClient().createOrder(amount, booking.id, { booking_id: booking.id });
      const saved = await db.from('bookings').update({ razorpay_order_id: order.id })
        .eq('id', booking.id).is('razorpay_order_id', null);
      if (saved.error) throw new Error(saved.error.message);
      // If two clicks raced, both use the order that was saved first
      const again = await db.from('bookings').select('razorpay_order_id').eq('id', booking.id).single();
      orderId = again.data?.razorpay_order_id ?? null;
    } catch (e) {
      console.error('Order creation failed:', e);
      return fail(502, 'Payment service unavailable. Try again.');
    }
  }
  if (!orderId) return fail(500, 'Could not save the order');

  return NextResponse.json({ keyId: process.env.RAZORPAY_KEY_ID, orderId, amount });
}
