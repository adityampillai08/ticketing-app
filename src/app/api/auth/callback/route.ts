import { NextResponse } from 'next/server';
import { sessionClient, serviceClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') as string | null;

  if (!code) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  try {
    // Exchange the code for a session. sessionClient() saves the session cookies.
    const supabase = await sessionClient();

    // Get the login_type cookie (set by the Google OAuth initiator)
    const cookieHeader = request.headers.get('cookie') || '';
    const loginTypeMatch = cookieHeader.match(/login_type=([^;]+)/);
    const loginType = loginTypeMatch ? decodeURIComponent(loginTypeMatch[1]) : null;

    const isOrganizerAttempt = loginType === 'organizer';

    const { data: authData, error: authError } = await supabase.auth.exchangeCodeForSession(code);

    if (authError || !authData?.user) {
      console.error('Auth callback error:', authError);
      // Clear the login_type cookie
      const errorResponse = NextResponse.redirect(new URL('/login', request.url));
      errorResponse.cookies.set('login_type', '', { maxAge: 0 });
      return errorResponse;
    }

    // Get the user's profile to check their role
    const { data: profileData } = await serviceClient()
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .single();

    const userRole = profileData?.role || 'attendee';

    // If user tried organizer card but is not staff, show denied
    if (isOrganizerAttempt && (userRole !== 'volunteer' && userRole !== 'admin')) {
      const deniedResponse = NextResponse.redirect(new URL('/denied?reason=not_organizer', request.url));
      deniedResponse.cookies.set('login_type', '', { maxAge: 0 });
      return deniedResponse;
    }

    // Redirect based on role
    const redirectUrl = userRole === 'admin'
      ? '/admin'
      : userRole === 'volunteer'
      ? '/scan'
      : '/';

    const response = NextResponse.redirect(new URL(redirectUrl, request.url));

    // Clear the login_type cookie
    response.cookies.set('login_type', '', { maxAge: 0 });

    return response;
  } catch (error) {
    console.error('Callback error:', error);
    return NextResponse.redirect(new URL('/login', request.url));
  }
}