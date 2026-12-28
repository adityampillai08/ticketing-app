import { getUserAndRole } from '@/lib/supabase-server';
import Link from "next/link";

// Use Node.js runtime for full cookies() support with cacheComponents
export const runtime = 'nodejs';

export default async function AdminPage() {
  const { user, role } = await getUserAndRole();

  if (!user || role !== 'admin') {
    // Return access denied page - no protected content shown
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-gray-800">
          <h1 className="text-3xl font-bold text-red-600 mb-4">Access Denied</h1>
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
    .select('capacity')
    .eq('id', '00000000-0000-0000-0000-000000000001')
    .single();

  if (eventError) {
    console.error('Error fetching event:', eventError);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-gray-800">
          <h1 className="text-3xl font-bold text-red-600 mb-4">Error</h1>
          <p>Failed to load event data</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  const capacity = eventData?.capacity;

  // Get bookings list with user email
  const { data: bookings, error } = await db
    .from('bookings')
    .select(`
      id, seat_no, status, expires_at, created_at,
      profiles!inner (email, full_name)
    `)
    .eq('event_id', '00000000-0000-0000-0000-000000000001')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Admin dashboard error:', error);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-gray-800">
          <h1 className="text-3xl font-bold text-red-600 mb-4">Error</h1>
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
      <main className="flex flex-1 w-full max-w-2xl flex-col items-center justify-between py-8 px-6">
        <h1 className="text-3xl font-semibold mb-4">Admin Dashboard</h1>

        <div className="grid grid-cols-1 gap-4 mb-6 w-full max-w-md">
          <div className="bg-gray-800 rounded p-4 text-center">
            <div className="text-3xl font-bold text-purple-400">{seatsTaken}</div>
            <div className="text-zinc-400">Seats taken</div>
          </div>
          <div className="bg-gray-800 rounded p-4 text-center">
            <div className="text-3xl font-bold text-green-400">{seatsLeft}</div>
            <div className="text-zinc-400">Seats left</div>
          </div>
        </div>

        <div className="w-full max-w-md overflow-x-auto">
          <table className="w-full bg-gray-800 rounded">
            <thead>
              <tr className="border-b border-zinc-600">
                <th className="text-left text-zinc-300 px-4 py-2 text-sm">Seat</th>
                <th className="text-left text-zinc-300 px-4 py-2 text-sm">Email</th>
                <th className="text-left text-zinc-300 px-4 py-2 text-sm">Status</th>
                <th className="text-left text-zinc-300 px-4 py-2 text-sm">Booked at</th>
              </tr>
            </thead>
            <tbody>
              {bookings?.map((b, i) => (
                <tr key={i} className="border-b border-zinc-600 hover:bg-gray-700">
                  <td className="px-4 py-2 text-sm">{b.seat_no}</td>
                  <td className="px-4 py-2 text-sm">{(b.profiles as unknown as { email: string })?.email || '—'}</td>
                  <td className="px-4 py-2 text-sm">
                    {b.status === 'HELD' ? 'Held' : b.status === 'CONFIRMED' ? 'Confirmed' : b.status}
                  </td>
                  <td className="px-4 py-2 text-xs text-zinc-400">{new Date(b.created_at).toLocaleString()}</td>
                </tr>
              )) || <tr><td colSpan={4} className="px-4 py-2 text-center text-zinc-500">No bookings yet</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="mt-6 text-right">
          <Link href="/login" className="underline text-zinc-300">
            ← Back to login
          </Link>
        </div>
      </main>
    </div>
  );
}