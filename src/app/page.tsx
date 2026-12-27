import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Link from "next/link";

// Force Node.js runtime for full cookies() support
export const runtime = 'nodejs';

// Get server-side data: seats left, event details, user info
async function getLandingData() {
  const cookieStore = await cookies();

  // Create server client WITH cookies for user identification
  const supabaseAuth = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {
          // Set cookies won't be used in this function, but required by the type
        },
      },
    }
  );

  // Get event info
  const { data: event } = await supabaseAuth
    .from('events')
    .select('id, name, venue, starts_at, capacity, price_paise, hold_seconds')
    .single();

  // Count seats left (CONFIRMED + unexpired HELD)
  const { count: seatsLeft } = await supabaseAuth
    .from('bookings')
    .select('id', { count: 'exact' })
    .eq('event_id', event?.id)
    .in('status', ['HELD', 'CONFIRMED']);

  // Get user if logged in - using auth client that reads cookies
  const { data: { user} } = await supabaseAuth.auth.getUser();

  // Get user's active booking if exists - using auth client
  const { data: activeBooking } = await supabaseAuth
    .from('bookings')
    .select('id, seat_no, status, expires_at')
    .eq('event_id', event?.id)
    .eq('user_id', user?.id)
    .in('status', ['HELD', 'CONFIRMED'])
    .single();

  return {
    event,
    seatsLeft: event?.capacity ? event.capacity - (seatsLeft || 0) : 0,
    user: user ? { id: user.id, email: user.email } : null,
    activeBooking,
  };
}

export default async function HomePage() {
  const { event, seatsLeft, user, activeBooking } = await getLandingData();

  const priceRupees = event?.price_paise ? (event.price_paise / 100) : 199;
  const isSoldOut = seatsLeft <= 0;
  // Use HTML entity for apostrophe to satisfy linter
  const eventName = event?.name || "Afterglow &#39;27";
  const venue = event?.venue || "College Auditorium";
  const startsAt = event?.starts_at ? new Date(event.starts_at).toLocaleString() : "";

  return (
    <div className="flex min-h-screen flex-col bg-black text-white font-sans">
      {/* Bold fest poster hero section */}
      <section className="flex-1 flex flex-col items-center justify-center relative overflow-hidden">
        {/* Background with grain texture */}
        <div
          className="absolute inset-0 bg-gradient-to-br from-purple-900 via-indigo-900 to-black opacity-90"
          style={{
            backgroundImage: "radial-gradient(circle at 20% 50%, rgba(255,255,255,0.1) 0%, transparent 20%)",
            filter: "contrast(120%) brightness(110%)"
          }}
        />

        {/* Grain overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: "url(\"data:image/svg256,colorspace=sRGB:0.5/0.5/0.5/0.03\")",
            opacity: 0.3
          }}
        />

        <div className="relative z-10 flex flex-col items-center gap-8 px-6 py-12 max-w-2xl">
          {/* Event name - large, bold */}
          <h1 className="text-8xl font-bold text-white leading-none tracking-tight drop-shadow-xl" dangerouslySetInnerHTML={{ __html: eventName }} />

          {/* Venue */}
          <p className="text-2xl text-zinc-300 font-light">
            {venue}
          </p>

          {/* Date/Time */}
          <p className="text-zinc-400">
            {startsAt}
          </p>

          {/* Price and availability */}
          <div className="flex flex-col items-center gap-4 mt-6">
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-bold text-white">₹{priceRupees}</span>
              <span className="text-zinc-400">/ticket</span>
            </div>

            {/* Seats info */}
            <div className="bg-white/10 backdrop-blur-sm rounded-full px-6 py-3">
              <p className="text-3xl font-semibold text-white">
                {seatsLeft > 0 ? `${seatsLeft} seats left` : 'Sold out'}
              </p>
            </div>
          </div>

          {/* Reserve / Release button area */}
          <div className="flex flex-col gap-4 w-full max-w-sm">
            {isSoldOut ? (
              <div className="w-full">
                <button
                  disabled
                  className="w-full rounded-full bg-zinc-700 px-6 py-4 text-xl font-bold text-zinc-400 cursor-not-allowed"
                >
                  Sold Out
                </button>
              </div>
            ) : activeBooking ? (
              // User has an active booking - show seat info
              <div className="w-full">
                <div className="rounded-full bg-green-900/30 border border-green-500 px-6 py-4 text-center">
                  <div className="text-sm text-green-300 mb-1">Your Seat</div>
                  <div className="text-3xl font-bold text-white mb-2">Seat {activeBooking.seat_no}</div>
                  <div className="text-xs text-zinc-400">
                    Status: {activeBooking.status}
                    {activeBooking.expires_at && ' • Expires soon'}
                  </div>
                </div>
                <Link
                  href="/checkout"
                  className="block w-full rounded-full bg-blue-600 px-6 py-4 text-xl font-bold text-white text-center transition-colors hover:bg-blue-700"
                >
                  Manage Booking
                </Link>
              </div>
            ) : user ? (
              // Logged in user, no booking - show reserve form
              <div className="w-full">
                <Link
                  href="/checkout"
                  className="w-full rounded-full bg-blue-600 px-6 py-4 text-xl font-bold text-white text-center transition-colors hover:bg-blue-700"
                >
                  Reserve Your Seat
                </Link>
              </div>
            ) : (
              // Not logged in
              <Link
                href="/login"
                className="w-full rounded-full bg-purple-600 px-6 py-4 text-xl font-bold text-white text-center transition-colors hover:bg-purple-700"
              >
                Reserve Your Seat
              </Link>
            )}
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute top-20 left-10 w-32 h-32 bg-purple-500/20 rounded-full blur-xl animate-pulse" />
        <div className="absolute bottom-20 right-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-xl animate-pulse" style={{ animationDelay: '0.5s' }} />
      </section>

      {/* Footer */}
      <footer className="flex justify-center bg-gray-900 py-6 text-zinc-500 text-sm">
        <p>Afterglow &#39;27 • College Fest 2027</p>
      </footer>
    </div>
  );
}