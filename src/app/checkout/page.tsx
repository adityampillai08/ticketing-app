import { redirect } from 'next/navigation';
import { serviceClient, sessionClient } from '@/lib/supabase-server';
import Countdown from './countdown';
import PayButton from './pay-button';
import Link from 'next/link';

async function getBooking(userId: string) {
  const { data, error } = await serviceClient()
    .from('bookings')
    .select('seat_no, status, expires_at, events(name, price_paise)')
    .eq('user_id', userId)
    .in('status', ['HELD', 'CONFIRMED'])
    .maybeSingle();
  if (error) throw new Error(error.message);

  if (!data) return null;
  const secondsLeft = Math.floor((Date.parse(data.expires_at) - Date.now()) / 1000);
  if (data.status === 'HELD' && secondsLeft <= 0) return null;

  const event = data.events as unknown as { name: string; price_paise: number };
  return { seatNo: data.seat_no, status: data.status, secondsLeft, event };
}

export default async function CheckoutPage() {
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const booking = await getBooking(user.id);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 px-6 py-12 text-center">
      {!booking ? (
        <>
          <h1 className="text-2xl font-bold">No active hold</h1>
          <p className="text-muted-foreground">Your hold ran out or was released.</p>
          <Link href="/" className="underline">Back to the event</Link>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">{booking.event.name}</h1>
          <p className="text-4xl font-bold">Seat {booking.seatNo}</p>
          <p className="text-xl">₹{booking.event.price_paise / 100}</p>
          {booking.status === 'HELD' ? (
            <>
              <Countdown seconds={booking.secondsLeft} />
              <PayButton rupees={booking.event.price_paise / 100} />
              <form action="/api/release" method="post">
                <button
                  type="submit"
                  className="w-full rounded-full border border-border px-5 py-3 text-base font-medium hover:bg-muted transition-colors"
                >
                  Release this seat
                </button>
              </form>
            </>
          ) : (
            <Link href="/tickets" className="underline">Booking confirmed. View your ticket</Link>
          )}
        </>
      )}
    </main>
  );
}