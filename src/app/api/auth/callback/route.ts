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

    // Exchange the code for a session
    const { data: authData, error: authError } = await supabase.auth.exchangeCodeForSession(code);

    if (authError || !authData?.user) {
      console.error('Auth callback error:', authError);
      return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
    }

    // Get the user's profile to check their role
    const { data: profileData } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .single();

    const userRole = profileData?.role || 'attendee';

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

    return response;
  } catch (error) {
    console.error('Callback error:', error);
    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
  }
}