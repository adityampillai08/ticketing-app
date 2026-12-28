import Link from 'next/link';
import { redirect } from 'next/navigation';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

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
    <main className="mx-auto flex min-h-screen flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      {!booking ? (
        <>
          <h1 className="text-2xl font-bold">No active hold</h1>
          <p>Your hold ran out or was released.</p>
          <Link href="/" className="underline">Back to the event</Link>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">{booking.event.name}</h1>
          <p className="text-5xl font-bold">Seat {booking.seatNo}</p>
          <p className="text-xl">₹{booking.event.price_paise / 100}</p>
          {booking.status === 'HELD' ? (
            <>
              <p className="text-lg mb-4">Held for {Math.floor(booking.secondsLeft / 60)}:{String(booking.secondsLeft % 60).padStart(2, '0')}</p>
              <form action="/api/release" method="post">
                <button type="submit" className="mt-4 w-full rounded bg-orange-600 px-4 py-2 text-sm font-medium text-white">
                  Release this seat
                </button>
              </form>
            </>
          ) : (
            <p>Booking confirmed</p>
          )}
        </>
      )}
    </main>
  );
}