import { redirect } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

// Force Node.js runtime for server-side logic and QRCode generation
export const runtime = 'nodejs';

async function getTicket(userId: string) {
  const db = serviceClient();

  // Get user's confirmed booking and associated ticket
  const { data: booking, error: bookingError } = await db
    .from('bookings')
    .select(`
      id, seat_no, status, confirmed_at,
      events (name, venue, starts_at),
      tickets (id, token, checked_in_at)
    `)
    .eq('user_id', userId)
    .eq('status', 'CONFIRMED')
    .maybeSingle();

  if (bookingError) throw new Error(bookingError.message);
  if (!booking) return null;

  // Ensure ticket object exists
  const ticket = Array.isArray(booking.tickets) ? booking.tickets[0] : booking.tickets;
  if (!ticket) return null;

  const event = booking.events as unknown as { name: string; venue: string; starts_at: string };

  // Generate QR Code data URL server-side from ticket token
  const qrDataUrl = await QRCode.toDataURL(ticket.token, {
    width: 256,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });

  return {
    seatNo: booking.seat_no,
    confirmedAt: booking.confirmed_at,
    event,
    token: ticket.token,
    checkedInAt: ticket.checked_in_at,
    qrDataUrl,
  };
}

export default async function TicketsPage() {
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const ticketData = await getTicket(user.id);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white p-4">
      <main className="w-full max-w-sm bg-gray-800 rounded-lg p-6 text-center shadow-xl">
        {!ticketData ? (
          <div className="py-8">
            <h1 className="text-2xl font-bold mb-4 text-amber-400">No Confirmed Ticket</h1>
            <p className="text-zinc-300 mb-6">You don&apos;t have a confirmed ticket for Afterglow &apos;27 yet.</p>
            <Link
              href="/"
              className="inline-block rounded-full bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-700 transition"
            >
              Reserve a Seat
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <span className="bg-purple-900 text-purple-200 text-xs font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              {ticketData.checkedInAt ? 'Checked In' : 'Valid Ticket'}
            </span>

            <h1 className="text-3xl font-black text-white">{ticketData.event.name}</h1>
            <p className="text-sm text-zinc-400">{ticketData.event.venue}</p>

            <div className="my-2 bg-white p-3 rounded-xl shadow-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ticketData.qrDataUrl}
                alt="Ticket QR Code"
                className="w-48 h-48 mx-auto"
              />
            </div>

            <div className="bg-gray-700 w-full py-3 rounded-lg my-1">
              <p className="text-xs text-zinc-400 uppercase tracking-widest">Seat Number</p>
              <p className="text-4xl font-black text-purple-400">{ticketData.seatNo}</p>
            </div>

            <div className="text-xs text-zinc-400 space-y-1">
              <p>Show this QR code at the gate for entry.</p>
              <p className="font-mono text-[10px] break-all opacity-60">ID: {ticketData.token.replace(/'/g, "&apos;")}</p>
            </div>

            <div className="mt-4 border-t border-gray-700 pt-4 w-full">
              <Link href="/" className="text-sm text-purple-400 hover:underline">
                ← Back to Event
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}