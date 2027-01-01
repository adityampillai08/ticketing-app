import Link from 'next/link';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

type Ticket = { token: string; checked_in_at: string | null };

export default async function TicketsPage() {
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Only this user's confirmed booking
  const { data, error } = await serviceClient()
    .from('bookings')
    .select('seat_no, events(name, venue, starts_at), tickets(token, checked_in_at)')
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

  const isCheckedIn = ticket.checked_in_at ? true : false;

  return (
    <main
      className="relative mx-auto min-h-screen px-6 py-8 flex flex-col items-center background-gradient"
    >
      {/* Pass card */}
      <div className="relative w-full max-w-[380px] min-h-[560px] rounded-2xl bg-white shadow-xl overflow-hidden flex flex-col">

        {/* POSTER TOP - rich gradient with EVENT PASS label */}
        <div className="h-48 rounded-t-2xl bg-gradient-to-br from-cyan-500 to-blue-600 to-indigo-600 flex flex-col items-center justify-center gap-2">
          <span className="text-xs uppercase tracking-wider text-white/90">EVENT PASS</span>
          <span className="text-5xl font-extrabold text-white tracking-widest">Afterglow &apos;27</span>
          <p className="text-lg text-white/80">{event.venue}</p>
        </div>

        {/* SEAT, VENUE, DATE, ADMIT fields - spaced evenly */}
        <div className="flex-1 p-6 flex flex-col space-y-1.5 pt-2">
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-0.5">SEAT</div>
          <p className="text-4xl font-extrabold text-[#0f172a] break-all">{data.seat_no}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-0.5">VENUE</div>
          <p className="text-sm text-sky-300">{event.venue}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-0.5">DATE</div>
          <p className="text-sm text-sky-300">{date}</p>
          <div className="text-xs uppercase tracking-wider text-sky-400 mb-0.5">ADMIT</div>
          <p className="text-sm text-sky-300">1</p>
        </div>

        {/* PERFORATION line - dashed with circular notches on card edges only */}
        <div className="border-t border-dashed border-2 border-sky-300/20 mx-2 mt-1">
          <div className="w-px h-full bg-white absolute left-1/2 transform -translate-x-1/2" />
          <div className="w-px h-full bg-white absolute right-1/2 transform -translate-x-1/2" />
        </div>

        {/* QR PANEL - solid black QR, no mask/opacity/overlay above it */}
        <div className="flex-1 rounded-b-none bg-white px-4 py-4">
          <img
            src={qr}
            alt="Your ticket QR code"
            className="w-full h-auto block mx-auto"
            style={{ maxWidth: 280, maxHeight: 280, imageRendering: 'pixelated' }}
          />
        </div>

        {/* Ticket code and gate info under QR */}
        <div className="p-4 pt-2 text-center">
          <p className="text-xs text-sky-400 mb-1 break-all">{ticket.token}</p>
          <p className="text-xs text-sky-300">Show this at the gate</p>
        </div>

        {/* Checked-in badge if applicable */}
        {isCheckedIn && (
          <div className="p-2 text-xs text-green-500 mt-2">Checked in</div>
        )}
      </div>
    </main>
  );
}