import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Link from "next/link";

// Force Node.js runtime for full cookies() support
export const runtime = 'nodejs';

// Types
type BookingData = {
  id: string;
  seat_no: number;
  status: string;
  expires_at: string | null;
  created_at: string;
  isConfirmed: boolean;
  isExpired: boolean;
  timeLeftFormatted: string;
};

type CheckoutData = {
  user: { id: string; email: string };
  booking: BookingData;
};

type EmptyData = {
  user: { id: string; email: string };
  noBooking: boolean;
};

// Get server-side data: user's active booking with all calculations
async function getCheckoutData(): Promise<CheckoutData | EmptyData | null> {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {
          // Set cookies won't be used on checkout page, but required by the type
        },
      },
    }
  );

  // Get user
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  // Get active booking
  const EVENT_ID = '00000000-0000-0000-0000-000000000001';

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, seat_no, status, expires_at, created_at')
    .eq('event_id', EVENT_ID)
    .eq('user_id', user.id)
    .in('status', ['HELD', 'CONFIRMED'])
    .single();

  if (!booking) {
    return { user: { id: user.id, email: user.email || '' }, noBooking: true };
  }

  // All calculations done on server before render
  const now = Date.now();
  const expiresAt = booking.expires_at ? new Date(booking.expires_at) : null;
  const timeLeft = expiresAt ? Math.max(0, expiresAt.getTime() - now) : 0;
  const minutesLeft = Math.floor(timeLeft / 60000);
  const secondsLeft = Math.floor((timeLeft % 60000) / 1000);
  const timeLeftFormatted = timeLeft > 0
    ? `${minutesLeft}:${secondsLeft.toString().padStart(2, '0')}`
    : 'Expired';
  const isConfirmed = booking.status === 'CONFIRMED';
  const isExpired = timeLeft <= 0;

  return {
    user: { id: user.id, email: user.email || '' },
    booking: {
      id: booking.id,
      seat_no: booking.seat_no,
      status: booking.status,
      expires_at: booking.expires_at,
      created_at: booking.created_at,
      isConfirmed,
      isExpired,
      timeLeftFormatted,
    },
  };
}

export default async function CheckoutPage() {
  const data = await getCheckoutData();

  // Not logged in - redirect to login
  if (!data || 'noBooking' in data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
        <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
          <h1 className="text-3xl font-bold text-red-600">Session Expired</h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-400 mb-4">
            Your session has expired or you don&#39;t have an active booking.
          </p>
          <Link href="/login" className="underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  // TypeScript now knows data has booking
  const booking = data.booking;

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans dark:bg-black">
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-black dark:text-white mb-2">
              Your Booking
            </h1>
            <p className="text-zinc-600 dark:text-zinc-400">
              {booking.isConfirmed ? 'Booking Confirmed' : 'Seat Reserved'}
            </p>
          </div>

          {/* Booking card */}
          <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-6 mb-6">
            <div className="flex flex-col items-center gap-4">
              {/* Seat number */}
              <div className="text-center">
                <div className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">Your Seat</div>
                <div className="text-4xl font-bold text-black dark:text-white">
                  Seat {booking.seat_no}
                </div>
              </div>

              {/* Status badge */}
              <div className={`px-4 py-2 rounded-full text-sm font-medium ${
                booking.isConfirmed
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200'
              }`}>
                {booking.isConfirmed ? 'Confirmed' : 'Pending Payment'}
              </div>

              {/* Countdown timer - only show if not confirmed and not expired */}
              {!booking.isConfirmed && !booking.isExpired && (
                <div className="text-center">
                  <div className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">
                    Time remaining
                  </div>
                  <div className="text-2xl font-bold text-black dark:text-white">
                    {booking.timeLeftFormatted}
                  </div>
                </div>
              )}

              {/* Expired message */}
              {booking.isExpired && !booking.isConfirmed && (
                <div className="text-center">
                  <div className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">
                    Hold expired
                  </div>
                  <div className="text-lg text-amber-600 dark:text-amber-400 font-medium">
                    Your seat hold has expired
                  </div>
                </div>
              )}

              {/* Price */}
              <div className="text-center">
                <div className="text-sm text-zinc-600 dark:text-zinc-400 mb-1">Price</div>
                <div className="text-2xl font-bold text-black dark:text-white">₹199</div>
              </div>
            </div>
          </div>

          {/* Payment Status (Phase 4) */}
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 mb-6">
            <p className="text-blue-800 dark:text-blue-200 text-sm">
              <strong>Phase 4:</strong> Payment integration coming soon.
            </p>
            <p className="text-blue-700 dark:text-blue-300 text-xs mt-1">
              This seat is held for you. Complete payment within the hold period.
            </p>
          </div>

          {/* Release button */}
          <form action="/api/release" method="post">
            <div className="text-center">
              <button
                type="submit"
                className="rounded-full bg-zinc-200 dark:bg-gray-800 px-5 py-3 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-gray-700 transition-colors"
              >
                Release This Seat
              </button>
            </div>
          </form>

          {/* Back to home */}
          <div className="text-center mt-6">
            <Link href="/" className="underline text-zinc-600 dark:text-zinc-400">
              &larr; Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}