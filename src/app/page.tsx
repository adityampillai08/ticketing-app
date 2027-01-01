import Link from 'next/link';
import { serviceClient, sessionClient } from '@/lib/supabase-server';
import GradientASCII from '@/components/GradientASCII';
import GlobalStyles from '@/components/GlobalStyles';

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
      <GlobalStyles />
      {/* Decorative background */}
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

      <div className="relative z-10 w-full max-w-2xl mx-auto flex flex-col items-center px-4 animate-fade-rise">
        {/* Header */}
        <div className="text-center mb-12 w-full [mask-image:linear-gradient(to_bottom,black_60%,transparent_100%)] p-4">
          <h1 className="text-5xl sm:text-8xl font-extrabold mb-2 tracking-tight text-[#f6f8ff] drop-shadow-[0_4px_10px_rgba(255,255,255,0.2)]">
            Afterglow &apos;27
          </h1>
          <p className="text-lg sm:text-xl text-white font-medium">
            {event.venue} • {date}
          </p>
          <p className="text-sm text-sky-300 mt-1 uppercase tracking-widest font-mono">The annual college night</p>
        </div>

        {/* Ticket Card */}
        <div className="w-full max-w-[720px] bg-[#0b1230] border border-blue-500/30 rounded-2xl p-1 relative overflow-hidden shadow-2xl">
          <div className="flex flex-col md:flex-row border-2 border-dashed border-blue-900/50 rounded-xl">
            {/* Details */}
            <div className="p-6 md:p-8 flex-grow">
              <div className="text-xs font-bold uppercase tracking-widest text-sky-400 mb-2">Event Ticket</div>
              <h2 className="text-2xl font-bold text-white mb-1">{event.name}</h2>
              <p className="text-sky-100/70 text-sm mb-6">{event.venue}</p>
              <div className="text-white/90 text-sm">Admit One</div>
            </div>
            {/* Stub */}
            <div className="md:w-48 p-6 md:p-8 flex flex-col justify-center items-center bg-blue-900/20 border-t md:border-t-0 md:border-l border-dashed border-blue-900/50">
              <span className="text-xs uppercase tracking-wider text-gray-400">Price</span>
              <span className="text-4xl font-extrabold text-amber-400 mb-4">₹{event.price_paise / 100}</span>
              {/* Seat fill: green if >30 left, amber if <=30, red if <=15 */}
              <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
                {seatsLeft <= 15 && (
                  <div
                    className="bg-destructive h-full"
                    style={{ width: `${((event.capacity - seatsLeft) / event.capacity) * 100}%` }}
                  />
                )}
                {seatsLeft <= 30 && seatsLeft > 15 && (
                  <div
                    className="bg-warning/80 h-full"
                    style={{ width: `${((event.capacity - seatsLeft) / event.capacity) * 100}%` }}
                  />
                )}
                {seatsLeft > 30 && (
                  <div
                    className="bg-success/80 h-full"
                    style={{ width: `${((event.capacity - seatsLeft) / event.capacity) * 100}%` }}
                  />
                )}
                {/* Visible dot at 0 taken */}
                {seatsLeft === event.capacity && (
                  <div
                    className="bg-white/20 absolute left-1/2 -translate-x-1/2 top-1/2 w-1 h-1 rounded-full"
                  />
                )}
              </div>
              <span className="text-sm font-bold text-white mt-2" style={{ color: seatsLeft <= 15 ? '#ef4444' : seatsLeft <= 30 ? '#f59e0b' : '#22c55e' }}>
                {seatsLeft} seats left
              </span>
            </div>
          </div>
        </div>

        {/* Action Area */}
        <div className="w-full max-w-[720px] mt-6">
          {error && (
            <div className="mb-4 p-4 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-100 text-sm font-medium text-center">
              {MESSAGES[error] ?? 'Could not reserve. Try again.'}
            </div>
          )}

          {hasBooking ? (
            <Link
              href="/tickets"
              className="block w-full text-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-4 text-xl font-bold text-white shadow-lg hover:from-blue-500 hover:to-indigo-500 transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              View your ticket
            </Link>
          ) : seatsLeft <= 0 ? (
            <div className="block w-full text-center rounded-xl bg-zinc-800/50 py-4 text-xl font-bold text-zinc-500 border border-zinc-700 cursor-not-allowed">
              Sold out
            </div>
          ) : user ? (
            <form action="/api/reserve" method="post">
              <button
                type="submit"
                className="block w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-4 text-xl font-bold text-white shadow-lg hover:from-sky-400 hover:to-blue-500 transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                Reserve your seat
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              className="block w-full text-center rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-4 text-xl font-bold text-white shadow-lg hover:from-sky-400 hover:to-blue-500 transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Log in to reserve
            </Link>
          )}
        </div>

        {/* Footer */}
        <div className="text-[10px] text-gray-500 mt-12 mb-4">
          <Link href="/privacy" className="hover:text-gray-300 transition-colors">
            Privacy Policy & Terms
          </Link>
        </div>
      </div>
    </main>
  );
}
