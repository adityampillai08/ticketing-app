import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') as string | null;

  if (!code) {
    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Get the login_type cookie (set by the Google OAuth initiator)
    const cookies = request.headers.get('cookie') || '';
    const loginTypeMatch = cookies.match(/login_type=([^;]+)/);
    const loginType = loginTypeMatch ? decodeURIComponent(loginTypeMatch[1]) : null;

    const isOrganizerAttempt = loginType === 'organizer';

    // Exchange the code for a session
    const { data: authData, error: authError } = await supabase.auth.exchangeCodeForSession(code);

    if (authError || !authData?.user) {
      console.error('Auth callback error:', authError);
      // Clear the login_type cookie
      const errorResponse = NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
      errorResponse.cookies.set('login_type', '', { maxAge: 0 });
      return errorResponse;
    }

    // Get the user's profile to check their role
    const { data: profileData } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .single();

    const userRole = profileData?.role || 'attendee';

    // If user tried organizer card but is not staff, show denied
    if (isOrganizerAttempt && (userRole !== 'volunteer' && userRole !== 'admin')) {
      // Don't set auth cookie for denied users
      const deniedResponse = NextResponse.redirect(new URL('/denied?reason=not_organizer', 'http://localhost:3000'));
      deniedResponse.cookies.set('login_type', '', { maxAge: 0 });
      return deniedResponse;
    }

    // Set session cookie and redirect based on role
    const redirectUrl = userRole === 'admin'
      ? '/admin'
      : userRole === 'volunteer'
      ? '/scan'
      : '/';

    const response = NextResponse.redirect(new URL(redirectUrl, 'http://localhost:3000'));

    // Set the access token as a cookie
    if (authData.session?.access_token) {
      response.headers.set('Set-Cookie',
        `supabase-auth-token=${authData.session.access_token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600`
      );
    }

    // Clear the login_type cookie
    response.cookies.set('login_type', '', { maxAge: 0 });

    return response;
  } catch (error) {
    console.error('Callback error:', error);
    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
  }
}