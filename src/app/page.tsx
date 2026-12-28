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

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-900 px-4 py-8 text-white">
      <div className="w-full max-w-xs text-center">
        <h1 className="text-5xl font-black mb-2">{event.name}</h1>
        <p className="text-base mb-4">{event.venue}</p>
        <p className="text-sm text-purple-200 mb-4">{date}</p>
        <p className="text-3xl font-bold mb-4">₹{event.price_paise / 100}</p>
        <p className="text-xl mb-6">{seatsLeft > 0 ? `${seatsLeft} seats left` : 'Sold out'}</p>
        {error && <p className="text-amber-300">{MESSAGES[error] ?? 'Could not reserve. Try again.'}</p>}

        <div>
          {hasBooking ? (
            <a href="/checkout" className="block rounded-full bg-purple-600 px-6 py-3 text-lg font-bold text-white">
              View your seat
            </a>
          ) : seatsLeft <= 0 ? (
            <p className="rounded-full bg-zinc-800 px-6 py-4 text-xl font-bold">Sold out</p>
          ) : user ? (
            <form action="/api/reserve" method="post">
              <button type="submit" className="block rounded-full bg-purple-600 px-6 py-3 text-lg font-bold text-white">
                Reserve your seat
              </button>
            </form>
          ) : (
            <a href="/login" className="block rounded-full bg-purple-600 px-6 py-3 text-lg font-bold text-white">
              Log in to reserve
            </a>
          )}
        </div>
      </div>

      <div className="text-sm text-purple-200 mt-6">
        <Link href="/privacy" className="underline underline-offset-2 hover:text-purple-200">
          Privacy Policy
        </Link>
      </div>
    </main>
  );
}
