import Link from 'next/link';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

type Ticket = { token: string };

export default async function TicketsPage() {
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Only this user's confirmed booking
  const { data, error } = await serviceClient()
    .from('bookings')
    .select('seat_no, events(name, venue, starts_at), tickets(token)')
    .eq('user_id', user.id)
    .eq('status', 'CONFIRMED')
    .maybeSingle();
  if (error) throw new Error(error.message);

  // One ticket per booking, so Supabase returns an object, not a list
  const ticket = [data?.tickets].flat()[0] as Ticket | null | undefined;

  if (!data || !ticket) {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">No confirmed ticket</h1>
        <p className="mt-2 text-muted-foreground">Signed in as {user.email}</p>
        <Link href="/" className="mt-4 inline-block underline">Back to the event</Link>
      </main>
    );
  }

  const event = data.events as unknown as { name: string; venue: string; starts_at: string };
  const qr = await QRCode.toDataURL(ticket.token, { width: 280, margin: 2 });

  const date = new Date(event.starts_at).toLocaleDateString('en-IN', {
    dateStyle: 'full', timeZone: 'Asia/Kolkata',
  });

  return (
    <main
      className="relative mx-auto max-w-[380px] min-h-[520px] px-4 py-8 text-center overflow-hidden rounded-t-2xl bg-gradient-to-b from-[#0b1230] to-[#070b1f] shadow-2xl"
    >
        {/* Gradient header band */}
        <div className="h-24 rounded-t-2xl bg-gradient-to-br from-[#38bdf8] to-[#2a4fe0] flex items-center justify-center">
          <h1 className="text-xl font-extrabold text-white tracking-tighter">{event.name}</h1>
        </div>

        {/* SEAT, VENUE, DATE, ADMIT fields */}
        <div className="p-4 space-y-2">
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-1">SEAT</div>
          <p className="text-5xl font-extrabold text-[#f6f8ff]">{data.seat_no}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-1">VENUE</div>
          <p className="text-sm text-sky-300">{event.venue}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-1">DATE</div>
          <p className="text-sm text-sky-300">{date}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-1">ADMIT</div>
        </div>

        {/* Perforation line with notches - positioned below header */}
        <div className="absolute -inset-2 -bottom-2 w-full flex justify-between px-2 pointer-events-none">
          <div className="w-1 h-full border-t border-blue-500/30 opacity-70" />
          <div className="w-1 h-full border-t border-blue-500/30 opacity-70" />
          <svg className="w-6 h-6 text-blue-500/30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M8 12l4-4L20 12l-4 4" />
            <path d="M8 20l4-4L20 8l-4 4" />
          </svg>
        </div>

        {/* QR panel with rounded corners */}
        <div className="relative rounded-b-lg overflow-hidden bg-white shadow-lg" style={{ maxHeight: 200, marginTop: -100 }}>
          <img
            src={qr}
            alt="Your ticket QR code"
            className="w-full h-auto block"
            style={{ maxWidth: 280, maxHeight: 280 }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent" />
        </div>

        {/* Ticket code and gate info under QR */}
        <div className="p-4 pt-2">
          <p className="text-xs text-sky-400 mb-1 break-all">{ticket.token}</p>
          <p className="text-xs text-sky-300">Show this at the gate</p>
        </div>
      </main>
  );
}