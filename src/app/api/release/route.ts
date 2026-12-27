import { NextResponse } from 'next/server';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function POST(request: Request) {
  const fromForm = request.headers.get('accept')?.includes('text/html') ?? false;
  const reply = (body: object, status: number, page: string) =>
    fromForm
      ? NextResponse.redirect(new URL(page, request.url), 303)
      : NextResponse.json(body, { status });

  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return reply({ success: false, error: 'Please log in' }, 401, '/login');

  const { data, error } = await serviceClient()
    .rpc('release_hold', { p_user_id: user.id, p_event_id: EVENT_ID });
  if (error) {
    console.error('release_hold failed:', error.message);
    return reply({ success: false, error: 'server_error' }, 500, '/checkout');
  }
  return reply(data, data.success ? 200 : 400, '/');
}
