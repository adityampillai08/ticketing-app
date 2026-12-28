import Link from 'next/link';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

const MESSAGES: Record<string, string> = {
  'Sold out': 'All seats are taken.',
  'Too many attempts': 'You have reserved 5 times in an hour. Try again later.',
  busy: 'We are busy. Please press Reserve again.',
};

async function getData(userId?: string) {
  const db = serviceClient();
  const now = new Date().toISOString();

  const { data: event, error } = await db
    .from('events').select('name, venue, starts_at, capacity, price_paise')
    .eq('id', EVENT_ID).single();
  if (error) throw new Error(error.message);

  // Taken = confirmed, or held and not yet expired
  const { count, error: countError } = await db
    .from('bookings').select('id', { count: 'exact', head: true })
    .eq('event_id', EVENT_ID)
    .or(`status.eq.CONFIRMED,and(status.eq.HELD,expires_at.gt.${now})`);
  if (countError) throw new Error(countError.message);

  let hasBooking = false;
  if (userId) {
    const { data } = await db
      .from('bookings').select('id')
      .eq('event_id', EVENT_ID).eq('user_id', userId)
      .or(`status.eq.CONFIRMED,and(status.eq.HELD,expires_at.gt.${now})`);
    hasBooking = (data?.length ?? 0) > 0;
  }

  return { event, seatsLeft: event.capacity - (count ?? 0), hasBooking };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { event, seatsLeft, hasBooking } = await getData(user?.id);

  const date = new Date(event.starts_at).toLocaleDateString('en-IN', {
    dateStyle: 'full', timeZone: 'Asia/Kolkata',
  });
  const button = 'block w-full rounded-full bg-purple-600 px-6 py-4 text-xl font-bold text-white';

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-br from-purple-900 via-indigo-900 to-black px-6 py-12 text-center text-white">
      <h1 className="text-6xl font-black sm:text-8xl">{event.name}</h1>
      <p className="text-xl">{event.venue}</p>
      <p>{date}</p>
      <p className="text-4xl font-bold">₹{event.price_paise / 100}</p>
      <p className="text-2xl">{seatsLeft > 0 ? `${seatsLeft} seats left` : 'Sold out'}</p>
      {error && <p className="text-amber-300">{MESSAGES[error] ?? 'Could not reserve. Try again.'}</p>}

      <div className="w-full max-w-sm">
        {hasBooking ? (
          <a href="/checkout" className={button}>View your seat</a>
        ) : seatsLeft <= 0 ? (
          <p className="rounded-full bg-zinc-700 px-6 py-4 text-xl font-bold">Sold out</p>
        ) : user ? (
          <form action="/api/reserve" method="post">
            <button type="submit" className={button}>Reserve your seat</button>
          </form>
        ) : (
          <a href="/login" className={button}>Log in to reserve</a>
        )}
      </div>

      <div className="text-sm text-purple-200">
        <Link href="/privacy" className="underline underline-offset-2 hover:text-purple-100">
          Privacy Policy
        </Link>
      </div>
    </main>
  );
}
