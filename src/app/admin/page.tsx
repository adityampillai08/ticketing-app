import { getUserAndRole } from '@/lib/supabase-server';
import Link from "next/link";
import dynamic from 'next/dynamic';

// Use Node.js runtime for full cookies() support with cacheComponents
export const runtime = 'nodejs';

// DemoTools is a client component, only rendered when demoMode is true
const DemoTools = dynamic(() => import('./demo-tools'));

export default async function AdminPage() {
  const { user, role } = await getUserAndRole();

  if (!user || role !== 'admin') {
    // Return access denied page - no protected content shown
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-muted">
          <h1 className="text-3xl font-bold text-destructive mb-4">Access Denied</h1>
          <p>You need admin role. Your current role: {role ?? 'None'}</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  const db = (await import('@/lib/supabase-server')).serviceClient();

  // Get event info
  const { data: eventData, error: eventError } = await db
    .from('events')
    .select('capacity, price_paise, hold_seconds')
    .eq('id', '00000000-0000-0000-0000-000000000001')
    .single();

  if (eventError) {
    console.error('Error fetching event:', eventError);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-muted">
          <h1 className="text-3xl font-bold text-destructive mb-4">Error</h1>
          <p>Failed to load event data</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  const capacity = eventData?.capacity;
  const pricePaise = eventData?.price_paise ?? 19900;

  // Check if demo mode is enabled server-side
  const demoMode = process.env.DEMO_MODE === 'true';

  // Get bookings list with user email
  const { data: bookings, error: bookingsError } = await db
    .from('bookings')
    .select(`
      id, seat_no, status, expires_at, created_at,
      profiles!inner (email, full_name),
      payments!inner (razorpay_payment_id, amount_paise, status, refund_id, refund_claimed_at, created_at)
    `)
    .eq('event_id', '00000000-0000-0000-0000-000000000001')
    .order('created_at', { ascending: false });

  if (bookingsError) {
    console.error('Admin dashboard error:', bookingsError);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-muted">
          <h1 className="text-3xl font-bold text-destructive mb-4">Error</h1>
          <p>Failed to load bookings</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  const heldCount = bookings?.filter((_b) => _b.status === 'HELD').length ?? 0;
  const confirmedCount = bookings?.filter((_b) => _b.status === 'CONFIRMED').length ?? 0;
  const seatsTaken = heldCount + confirmedCount;
  const seatsLeft = capacity - seatsTaken;

  // Get transactions/payments data
  const { data: payments, error: paymentsError } = await db
    .from('payments')
    .select(`
      razorpay_payment_id, razorpay_order_id, amount_paise, status, refund_id, refund_claimed_at, created_at,
      bookings!inner (id, seat_no, status, user_id)
    `)
    .eq('bookings.event_id', '00000000-0000-0000-0000-000000000001')
    .order('created_at', { ascending: false });

  if (paymentsError) {
    console.error('Error fetching payments:', paymentsError);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-muted">
          <h1 className="text-3xl font-bold text-destructive mb-4">Error</h1>
          <p>Failed to load payments</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  // Get check-in data (tickets with check-in info)
  const { data: tickets, error: ticketsError } = await db
    .from('tickets')
    .select(`
      id, booking_id, token, checked_in_at, checked_in_by,
      bookings!inner (id, seat_no, status, profiles!inner (email, full_name))
    `)
    .eq('bookings.event_id', '00000000-0000-0000-0000-000000000001');

  if (ticketsError) {
    console.error('Error fetching tickets:', ticketsError);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-muted">
          <h1 className="text-3xl font-bold text-destructive mb-4">Error</h1>
          <p>Failed to load tickets</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  // Get refunds summary
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const refundsPending = payments?.filter((p: any) => p.status === 'refund_pending').length ?? 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const refundsFailed = payments?.filter((p: any) => p.status === 'refund_failed').length ?? 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const refundsSucceeded = payments?.filter((p: any) => p.status === 'refunded').length ?? 0;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
      <main className="flex flex-1 w-full max-w-2xl flex-col items-center justify-between py-8 px-6">
        <h1 className="text-3xl font-semibold mb-4">Admin Dashboard</h1>

        <div className="grid grid-cols-1 gap-4 mb-6 w-full max-w-md">
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-primary">{seatsTaken}</div>
            <div className="text-muted-foreground text-sm">Seats taken</div>
          </div>
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-green-400">{seatsLeft}</div>
            <div className="text-muted-foreground text-sm">Seats left</div>
          </div>
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-destructive">—</div>
            <div className="text-muted-foreground text-sm">Expired</div>
          </div>
          {/* Price display */}
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-accent">₹{pricePaise / 100}</div>
            <div className="text-muted-foreground text-sm">₹ per ticket</div>
          </div>
        </div>

        {/* Demo Tools (only when DEMO_MODE=true) */}
        {demoMode && <DemoTools />}

        {/* Transactions Section */}
        <div className="mb-6 w-full max-w-md">
          <h2 className="text-xl font-bold mb-3">Transactions</h2>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {payments?.map((p: any, i: number) => (
            <div key={i} className="bg-muted rounded p-3 mb-3 flex items-center justify-between">
              <div className="text-sm">
                <div>Payment: {p.razorpay_payment_id}</div>
                <div className="text-muted-foreground text-xs">Amount: ₹{p.amount_paise / 100}</div>
                <div className="text-muted-foreground text-xs">Status: {p.status}</div>
                {p.refund_id && (
                  <div className="mt-1 text-muted-foreground text-xs">
                    {p.refund_claimed_at ? 'Refund claimed' : 'Refund pending'}
                  </div>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                {new Date(p.created_at).toLocaleString()}
              </div>
            </div>
          )) || <p className="text-muted-foreground text-sm">No transactions yet</p>}
        </div>

        {/* Check-ins Section */}
        <div className="mb-6 w-full max-w-md">
          <h2 className="text-xl font-bold mb-3">Check-ins</h2>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {tickets?.map((t: any, i: number) => (
            <div key={i} className="bg-muted rounded p-3 mb-3 flex items-start justify-between">
              <div className="flex-1 flex flex-col">
                <div className="text-sm">Seat {t.bookings?.seat_no || '—'}</div>
                <div className="text-muted-foreground text-xs">Booking: {t.bookings?.id?.substring(0, 8)}...</div>
                {t.checked_in_at && (
                  <div className="mt-1 text-green-400 text-xs">
                    Checked in {new Date(t.checked_in_at).toLocaleTimeString()} by {(
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      (t.checked_in_by as any)?.email || 'staff'
                    )}
                  </div>
                )}
              </div>
              {t.token && (
                <span className="text-xs text-accent capitalize">{t.token.substring(0, 8)}...</span>
              )}
            </div>
          )) || <p className="text-muted-foreground text-sm">No check-ins yet</p>}
        </div>

        {/* Refunds Section */}
        <div className="mb-6 w-full max-w-md">
          <h2 className="text-xl font-bold mb-3">Refunds</h2>
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="bg-red-500/20 rounded p-2">
              <div className="text-red-400 text-sm">Pending: {refundsPending}</div>
            </div>
            <div className="bg-orange-500/20 rounded p-2">
              <div className="text-orange-400 text-sm">Failed: {refundsFailed}</div>
            </div>
            <div className="bg-green-500/20 rounded p-2">
              <div className="text-green-400 text-sm">Succeeded: {refundsSucceeded}</div>
            </div>
          </div>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {payments?.filter((p: any) => p.status !== 'captured').map((p: any, i: number) => (
            <div key={i} className="bg-muted rounded p-2 mb-2 text-sm">
              <div>{p.razorpay_payment_id}: {p.status}</div>
              {p.refund_id && (
                <div className="mt-1 text-muted-foreground text-xs">Refund ID: {p.refund_id}</div>
              )}
            </div>
          ))}
        </div>

        {/* Booking Summary */}
        <div className="grid grid-cols-1 gap-4 mb-6 w-full max-w-md">
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-primary">{heldCount}</div>
            <div className="text-muted-foreground text-sm">Held</div>
          </div>
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-green-400">{confirmedCount}</div>
            <div className="text-muted-foreground text-sm">Confirmed</div>
          </div>
          <div className="bg-muted rounded p-4 text-center">
            <div className="text-3xl font-bold text-red-400">—</div>
            <div className="text-muted-foreground text-sm">Expired</div>
          </div>
        </div>

        <div className="mt-6 text-right">
          <Link href="/login" className="underline text-muted-foreground">
            ← Back to login
          </Link>
        </div>
      </main>
    </div>
  );
}