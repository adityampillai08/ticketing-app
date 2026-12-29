import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';
import { sessionClient, serviceClient } from '@/lib/supabase-server';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function POST(request: Request) {
  const fromForm = request.headers.get('accept')?.includes('text/html') ?? false;
  const reply = (body: object, status: number, page: string) =>
    fromForm
      ? NextResponse.redirect(new URL(page, request.url), 303)
      : NextResponse.json(body, { status });

  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return reply({ success: false, error: 'Please log in' }, 401, '/login');

  const db = serviceClient();

  // Get the user's current booking
  const { data: booking, error: bookingError } = await db
    .from('bookings')
    .select('id, seat_no, status, expires_at, events!inner(price_paise)')
    .eq('user_id', user.id)
    .eq('event_id', EVENT_ID)
    .maybeSingle();

  if (bookingError) return reply({ success: false, error: bookingError.message }, 500, '/checkout');
  if (!booking) return reply({ success: false, error: 'No active hold found' }, 404, '/');

  if (booking.status !== 'HELD') {
    return reply({ success: false, error: 'Booking is not in HELD status' }, 400, '/checkout');
  }

  // Check if hold has expired
  const now = new Date();
  const secondsLeft = Math.floor((Date.parse(booking.expires_at) - now.getTime()) / 1000);
  if (secondsLeft <= 0) {
    return reply({ success: false, error: 'Hold has expired, please reserve again' }, 400, '/checkout');
  }

  // Create Razorpay order - amount in paise
  const amount = (booking as any).events.price_paise;
  const receipt = booking.id; // Use booking ID as receipt

  try {
    // TODO: Call real Razorpay API when keys are available
    // const order = await createRazorpayOrder(amount, 'INR', receipt);
    const order = {
      id: `order_${uuidv4()}`,
      amount,
      currency: 'INR',
      receipt
    };

    // Save the order ID to the booking
    const { error: updateError } = await db
      .from('bookings')
      .update({ razorpay_order_id: order.id })
      .eq('id', booking.id);

    if (updateError) return reply({ success: false, error: updateError.message }, 500, '/checkout');

    return reply({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt
    }, 200, '/checkout');
  } catch (error: any) {
    console.error('Razorpay order creation failed:', error.message);
    return reply({ success: false, error: 'Payment service unavailable' }, 500, '/checkout');
  }
}

export const revalidate = 0;

// Simple UUID generator for development
function uuidv4(): string {
  const chars = '0123456789abcdef';
  let uuid = '';
  for (let i = 0; i < 32; i++) {
    uuid += chars.charAt(Math.floor(Math.random() * 16));
  }
  return uuid.substr(0, 8) + '-' + uuid.substr(8, 4) + '-4' + uuid.substr(12, 3) + '-' + uuid.substr(16, 4) + '-' + uuid.substr(20, 12);
}
