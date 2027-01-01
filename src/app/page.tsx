import Link from 'next/link';
import { serviceClient, sessionClient } from '@/lib/supabase-server';
import GradientASCII from '@/components/GradientASCII';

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
    <main className="relative flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-8 overflow-hidden bg-[#070b1f] text-white">
      {/* Full-screen decorative background animation, pointer-events-none, never blocks clicks */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-95 [@media(prefers-reduced-motion:reduce)]:hidden">
        <GradientASCII
          colors={['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8']}
          shape="horizon"
          characters=" .·+*✦★♪♫"
          cellSize={14}
          density={0.8}
        />
      </div>
      <div className="pointer-events-none fixed inset-0 z-0 opacity-95 hidden [@media(prefers-reduced-motion:reduce)]:block bg-[#070b1f]" />

      {/* Dark overlay behind text for 100% readability */}
      <div className="relative z-10 w-full max-w-xl mx-auto text-center bg-[#070b1f]/90 backdrop-blur-md rounded-3xl p-8 sm:p-12 border border-blue-500/20 shadow-2xl">
        <div className="inline-block px-4 py-1.5 mb-4 text-xs font-bold uppercase tracking-widest text-white bg-blue-600/40 rounded-full border border-blue-400/30">
          College Fest &apos;27 Exclusive Event
        </div>

        <h1 className="text-5xl sm:text-6xl font-extrabold mb-3 tracking-tight text-white drop-shadow-md">
          {event.name}
        </h1>
        <p className="text-lg sm:text-xl mb-2 text-white font-bold">{event.venue}</p>
        <p className="text-sm text-sky-200 mb-6 font-mono">{date}</p>

        <div className="flex items-center justify-center gap-6 my-6 py-4 border-y border-white/10">
          <div>
            <span className="block text-xs uppercase tracking-wider text-gray-400">Price</span>
            <span className="text-3xl sm:text-4xl font-extrabold text-amber-400">₹{event.price_paise / 100}</span>
          </div>
          <div className="h-10 w-px bg-white/10"></div>
          <div>
            <span className="block text-xs uppercase tracking-wider text-gray-400">Availability</span>
            <span className={`text-3xl sm:text-4xl font-extrabold ${seatsLeft > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {seatsLeft > 0 ? `${seatsLeft} left` : 'Sold out'}
            </span>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm font-medium">
            {MESSAGES[error] ?? 'Could not reserve. Try again.'}
          </div>
        )}

        <div className="mt-8">
          {hasBooking ? (
            <Link
              href="/tickets"
              className="block w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-4 text-xl font-bold text-white shadow-lg hover:from-blue-500 hover:to-indigo-500 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              View your ticket &rarr;
            </Link>
          ) : seatsLeft <= 0 ? (
            <div className="block w-full rounded-2xl bg-zinc-800/80 px-8 py-4 text-xl font-bold text-zinc-400 cursor-not-allowed border border-zinc-700">
              Sold out
            </div>
          ) : user ? (
            <form action="/api/reserve" method="post">
              <button
                type="submit"
                className="block w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 text-xl font-bold text-white shadow-lg shadow-sky-500/25 hover:from-sky-400 hover:to-blue-500 transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                Reserve your seat now
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              className="block w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 px-8 py-4 text-xl font-bold text-white shadow-lg shadow-sky-500/25 hover:from-sky-400 hover:to-blue-500 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Log in to reserve
            </Link>
          )}
        </div>

        <div className="text-[10px] text-gray-500 mt-8 pt-4 border-t border-white/5">
          <Link href="/privacy" className="hover:text-gray-300 transition-colors">
            Privacy Policy & Terms
          </Link>
        </div>
      </div>
    </main>
  );
}
