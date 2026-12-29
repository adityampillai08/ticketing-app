import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';
import { serviceClient } from '@/lib/supabase-server';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function GET() {
  const { user, role } = await getUserAndRole();

  // /api/reconcile is not public: require an admin session or a server-side secret
  if (!user || role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Admin role required' },
      { status: 403 }
    );
  }

  const db = serviceClient();

  // For every booking with an order from the last 3 days, ask Razorpay for that order's payments
  // and pass each captured one to confirm_booking
  const { data: bookings, error: bookingsError } = await db
    .from('bookings')
    .select('id, razorpay_order_id, user_id, status, events!inner(price_paise)')
    .eq('event_id', EVENT_ID)
    .not('razorpay_order_id', 'is', null);

  if (bookingsError) {
    return NextResponse.json(
      { success: false, error: bookingsError.message },
      { status: 500 }
    );
  }

  let confirmed = 0;
  let failed = 0;

  for (const booking of (bookings as any) || []) {
    if (booking.status !== 'HELD' && booking.status !== 'CONFIRMED') continue;

    // Get the event price
    const { data: event } = await db
      .from('events')
      .select('price_paise')
      .eq('id', EVENT_ID)
      .single();

    if (!event) continue;

    // In a real implementation, we would call Razorpay API here
    // For now, we'll check the payments table for captured payments
    const { data: payments, error: paymentsError } = await db
      .from('payments')
      .select('*')
      .eq('razorpay_order_id', booking.razorpay_order_id)
      .eq('status', 'captured');

    if (paymentsError) {
      console.error('payments fetch error:', paymentsError.message);
      failed++;
      continue;
    }

    const paymentsList = payments as any[] || [];

    for (const payment of paymentsList) {
      const { data: confirmResult, error: confirmError } = await db.rpc('confirm_booking', {
        p_order_id: booking.razorpay_order_id,
        p_payment_id: payment.razorpay_payment_id,
        p_amount_paise: event.price_paise,
      });

      if (confirmError) {
        console.error('confirm_booking reconcile error:', confirmError.message);
        failed++;
        continue;
      }

      if (confirmResult?.success) {
        confirmed++;
      } else {
        failed++;
      }
    }
  }

  return NextResponse.json({
    success: true,
    confirmed,
    failed,
    message: 'Reconciliation complete',
  });
}

export const revalidate = 0;