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
    .select('seat_no, events(name, venue), tickets(token)')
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

  const event = data.events as unknown as { name: string; venue: string };
  const qr = await QRCode.toDataURL(ticket.token, { width: 320, margin: 4 });

  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center">
      <h1 className="text-2xl font-bold">{event.name}</h1>
      <p className="text-muted-foreground">{event.venue}</p>
      <p className="text-3xl font-bold">Seat {data.seat_no}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={qr}
        alt="Your ticket QR code"
        width={320}
        height={320}
        className="rounded-lg shadow-md"
      />
      <p className="break-all text-xs text-muted-foreground">{ticket.token}</p>
    </main>
  );
}