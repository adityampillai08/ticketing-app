import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Sign in with the demo credentials
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: process.env.DEMO_STUDENT_EMAIL || 'student@demo.local',
      password: process.env.DEMO_STUDENT_PASS || 'student123',
    });

    if (authError || !authData?.user) {
      console.error('Demo sign in error:', authError);
      return NextResponse.redirect(new URL('http://localhost:3000/login?error=demo_failed', request.url));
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
    response.cookies.set('user_role', userRole, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    console.error('Demo callback error:', error);
    return NextResponse.redirect(new URL('http://localhost:3000/login?error=server_error', request.url));
  }
}