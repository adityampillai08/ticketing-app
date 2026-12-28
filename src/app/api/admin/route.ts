import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';

export async function GET() {
  const { user, role } = await getUserAndRole();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (role !== 'admin') {
    return NextResponse.json({ error: 'Role required: admin' }, { status: 403 });
  }

  const db = (await import('@/lib/supabase-server')).serviceClient();

  // Get event info
  const { data: event } = await db
    .from('events')
    .select('capacity, price_paise')
    .eq('id', '00000000-0000-0000-0000-000000000001')
    .single();

  // Get held seats count
  const { count: heldCount } = await db
    .from('bookings')
    .select('*', { count: 'exact', head: true })
    .eq('event_id', '00000000-0000-0000-0000-000000000001')
    .eq('status', 'HELD');

  // Get confirmed seats count
  const { count: confirmedCount } = await db
    .from('bookings')
    .select('*', { count: 'exact', head: true })
    .eq('event_id', '00000000-0000-0000-0000-000000000001')
    .eq('status', 'CONFIRMED');

  const seatsTaken = (heldCount ?? 0) + (confirmedCount ?? 0);
  const seatsLeft = event?.capacity - seatsTaken;

  // Get bookings list with user email
  const { data: bookings } = await db
    .from('bookings')
    .select(`
      id, seat_no, status, expires_at, created_at,
      profiles!inner (email, full_name)
    `)
    .eq('event_id', '00000000-0000-0000-0000-000000000001')
    .order('created_at', { ascending: false });

  // Revenue is always 19900 paise per confirmed booking
  const revenue = (confirmedCount ?? 0) * 19900;

  return NextResponse.json({
    seatsTaken,
    seatsLeft,
    revenue,
    bookings: bookings || [],
  });
}