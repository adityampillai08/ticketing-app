import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sessionClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const type = new URL(request.url).searchParams.get('type') === 'organizer' ? 'organizer' : 'student';

  // Remember which card was clicked, only to choose a message later
  const cookieStore = await cookies();
  cookieStore.set('login_type', type, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 });

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/api/auth/callback', request.url).toString() },
  });

  if (error || !data.url) {
    console.error('Google sign-in could not start:', error?.message);
    return NextResponse.redirect(new URL('/login', request.url));
  }
  // Send the browser to Google
  return NextResponse.redirect(data.url);
}
