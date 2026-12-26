import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Get the authenticated user
    const { data: { user} } = await supabase.auth.getUser();

    if (!user) {
      // Not signed in - redirect to login
      return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
    }

    // Check the user's role from the database (NEVER from cookie)
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const userRole = profile?.role || 'attendee';

    // Only volunteers and admins can access organizer/admin areas
    // But per the request: Staff go to /admin or /scan by their database role
    // A non-staff email using the Organizer card sees "not an organizer account"
    if (userRole !== 'volunteer' && userRole !== 'admin') {
      // Non-staff user trying to access organizer area
      return NextResponse.redirect(new URL('/denied?reason=not_organizer', 'http://localhost:3000'));
    }

    // Staff user - redirect based on role
    if (userRole === 'admin') {
      return NextResponse.redirect(new URL('/admin', 'http://localhost:3000'));
    } else if (userRole === 'volunteer') {
      return NextResponse.redirect(new URL('/scan', 'http://localhost:3000'));
    }

    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));

  } catch (error) {
    console.error('Organizer route error:', error);
    return NextResponse.redirect(new URL('/login?error=server_error', 'http://localhost:3000'));
  }
}