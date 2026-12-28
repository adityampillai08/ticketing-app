import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const params = new URL(request.url).searchParams;
  const code = params.get('code');
  if (!code) {
    console.error('Google callback without a code:', params.get('error_description'));
    return go('/login');
  }

  // Swap the code from Google for a session, saved in cookies
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error('Code exchange failed:', error.message);
    return go('/login');
  }

  // The role comes from the database, never from the card
  const { data: profile } = await serviceClient()
    .from('profiles').select('role').eq('id', data.user.id).single();

  if (profile?.role === 'admin') return go('/admin');
  if (profile?.role === 'volunteer') return go('/scan');

  const cookieStore = await cookies();
  if (cookieStore.get('login_type')?.value === 'organizer') return go('/denied?reason=not_organizer');
  return go('/');
}
