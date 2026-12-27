import { NextResponse } from 'next/server';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

const ATTEMPTS = 4;

export async function POST(request: Request) {
  // A form post from a browser asks for HTML, so it gets a redirect
  const fromForm = request.headers.get('accept')?.includes('text/html') ?? false;
  const reply = (body: object, status: number, page: string) =>
    fromForm
      ? NextResponse.redirect(new URL(page, request.url), 303)
      : NextResponse.json(body, { status });

  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return reply({ success: false, error: 'Please log in' }, 401, '/login');

  const db = serviceClient();
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { data, error } = await db.rpc('reserve_seat', { p_user_id: user.id });
    if (!error) {
      if (data.success) return reply({ success: true, booking: data }, 200, '/checkout');
      const page = '/?error=' + encodeURIComponent(data.error);
      return reply({ success: false, error: data.error }, 400, page);
    }
    console.error('reserve_seat failed:', error.message);
    // Wait longer each time, with some randomness
    await new Promise((r) => setTimeout(r, 300 * 2 ** attempt + Math.random() * 300));
  }
  return reply({ success: false, error: 'busy' }, 503, '/?error=busy');
}
