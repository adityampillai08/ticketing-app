import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Force Node.js runtime for cookies()
export const runtime = 'nodejs';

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
      // Redirect to login page without the error parameter for security
      return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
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
      ? '/scan'
      : '/';

    const response = NextResponse.redirect(new URL(redirectUrl, 'http://localhost:3000'));
    // Store session in cookie - use Secure flag for production, but HttpOnly for dev
    if (authData.session?.access_token) {
      response.headers.set('Set-Cookie', `supabase-auth-token=${authData.session.access_token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600`);
    }

    return response;
  } catch (error) {
    console.error('Demo callback error:', error);
    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
  }
}