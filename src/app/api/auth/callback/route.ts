import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') as string | null;

  if (!code) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Exchange the code for a session
    const { data: authData, error: authError } = await supabase.auth.exchangeCodeForSession(code);

    if (authError || !authData?.user) {
      console.error('Auth callback error:', authError);
      return NextResponse.redirect(new URL('/login?error=auth_failed', request.url));
    }

    // Get the user's profile to check their role
    const { data: profileData } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .single();

    const userRole = profileData?.role || 'attendee';

    // Set role cookie and redirect
    const redirectUrl = userRole === 'admin'
      ? '/admin'
      : userRole === 'volunteer'
      ? '/organizer'
      : '/';

    const response = NextResponse.redirect(new URL(redirectUrl, request.url));

    // Set role in a cookie for client-side use (optional)
    response.cookies.set('user_role', userRole, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return response;
  } catch (error) {
    console.error('Callback error:', error);
    return NextResponse.redirect(new URL('/login?error=server_error', request.url));
  }
}