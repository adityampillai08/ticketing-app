import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';
import { serviceClient } from '@/lib/supabase-server';
import { verifyWebhookSignature } from '@/lib/razorpay';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function POST(request: Request) {
  const { user, role } = await getUserAndRole();

  // /api/reconcile is not public: require an admin session or a server-side secret
  if (!user || role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Admin role required' },
      { status: 403 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature') || '';
  const webhookSecret = process.env.WEBHOOK_SECRET || '';

  if (!webhookSecret) {
    return NextResponse.json(
      { success: false, error: 'Webhook secret not configured' },
      { status: 500 }
    );
  }

  // 1. Verify the signature on the raw body
  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { success: false, error: 'Invalid webhook signature' },
      { status: 400 }
    );
  }

  const payload = JSON.parse(rawBody);
  const eventType = payload.event;

  // Find or create webhook event record
  const { data: existingEvent } = await serviceClient()
    .from('webhook_events')
    .select('*')
    .eq('event_id', payload.id)
    .single();

  if (existingEvent && existingEvent.processed_at) {
    // Already processed - skip (idempotent)
    return NextResponse.json(
      { success: true, already_processed: true },
      { status: 200 }
    );
  }

  // Insert/update webhook event
  const { error: dbError } = await serviceClient()
    .from('webhook_events')
    .upsert({
      event_id: payload.id,
      type: eventType,
      payload: payload,
      processed_at: null,
    });

  if (dbError) {
    console.error('Webhook DB error:', dbError.message);
    return NextResponse.json(
      { success: false, error: 'Database error' },
      { status: 500 }
    );
  }

  let success = false;

  // 2. Process based on event type
  if (eventType === 'order.paid' || eventType === 'order.attempted') {
    // Order payment succeeded - find the booking and confirm
    success = await processOrderPayment(payload, serviceClient());
  } else if (eventType === 'payment.captured') {
    // Payment captured - find the booking and confirm
    success = await processPaymentCaptured(payload, serviceClient());
  } else if (eventType === 'payment.failed') {
    // Payment failed - never releases the seat, just logs
    success = await processPaymentFailed(payload, serviceClient());
  } else if (eventType === 'refund.processed') {
    // Refund processed - update payment status
    success = await processRefundProcessed(payload, serviceClient());
  } else if (eventType === 'refund.failed') {
    // Refund failed - update payment status
    success = await processRefundFailed(payload, serviceClient());
  } else {
    console.log(`Unhandled webhook event type: ${eventType}`);
    // Not an error, just unhandled
    success = true;
  }

  // 3. Set processed_at only after the work succeeds
  if (success) {
    await serviceClient()
      .from('webhook_events')
      .update({ processed_at: new Date() })
      .eq('event_id', payload.id);
  }

  return NextResponse.json({
    success,
    event_type: eventType,
  });
}

async function processOrderPayment(payload: any, db: any) {
  const orderId = payload.payload?.order_id;
  if (!orderId) return false;

  // Find the booking by order ID
  const { data: booking } = await db
    .from('bookings')
    .select('*')
    .eq('razorpay_order_id', orderId)
    .single();

  if (!booking || booking.status !== 'HELD') return false;

  // Get the event to check price
  const { data: event } = await db
    .from('events')
    .select('price_paise')
    .eq('id', EVENT_ID)
    .single();

  if (!event) return false;

  // Call confirm_booking with the order ID and amount from DB
  const { data: confirmResult, error: confirmError } = await db.rpc('confirm_booking', {
    p_order_id: orderId,
    p_payment_id: payload.payload?.razorpay_payment_id || '',
    p_amount_paise: event.price_paise,
  });

  if (confirmError) {
    console.error('confirm_booking error:', confirmError.message);
    return false;
  }

  return confirmResult?.success === true;
}

async function processPaymentCaptured(payload: any, db: any) {
  const paymentId = payload.payload?.payment_id;
  if (!paymentId) return false;

  // Find the booking by payment ID
  const { data: payment } = await db
    .from('payments')
    .select('*')
    .eq('razorpay_payment_id', paymentId)
    .single();

  if (!payment || payment.status !== 'refund_pending') return false;

  const bookingId = payment.booking_id;

  // Call confirm_booking
  const { data: event } = await db
    .from('events')
    .select('price_paise')
    .eq('id', EVENT_ID)
    .single();

  if (!event) return false;

  const { data: confirmResult, error: confirmError } = await db.rpc('confirm_booking', {
    p_order_id: payment.razorpay_order_id,
    p_payment_id: paymentId,
    p_amount_paise: event.price_paise,
  });

  if (confirmError) {
    console.error('confirm_booking error:', confirmError.message);
    return false;
  }

  return confirmResult?.success === true;
}

async function processPaymentFailed(payload: any, db: any) {
  const paymentId = payload.payload?.payment_id;
  if (!paymentId) return false;

  // Update payment status to reflect failure
  await db
    .from('payments')
    .update({ status: 'refund_pending' })
    .eq('razorpay_payment_id', paymentId);

  // Never release the seat per the rules
  return true;
}

async function processRefundProcessed(payload: any, db: any) {
  const paymentId = payload.payload?.payment_id;
  if (!paymentId) return false;

  // Update payment status to refunded
  await db
    .from('payments')
    .update({ status: 'refunded', refund_id: payload.payload?.refund_id || '' })
    .eq('razorpay_payment_id', paymentId);

  return true;
}

async function processRefundFailed(payload: any, db: any) {
  const paymentId = payload.payload?.payment_id;
  if (!paymentId) return false;

  // Update payment status to refund_failed
  await db
    .from('payments')
    .update({ status: 'refund_failed' })
    .eq('razorpay_payment_id', paymentId);

  return true;
}

export const revalidate = 0;
