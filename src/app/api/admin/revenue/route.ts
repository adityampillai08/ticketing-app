import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  // Get the session from cookies
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/supabase-auth-token=([^;]+)/);
  const accessToken = match ? decodeURIComponent(match[1]) : null;

  if (!accessToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Use the access token to get the user
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Check role from profiles (using service role for read access)
  const supabaseService = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  const { data: profile } = await supabaseService
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  const userRole = profile?.role || 'attendee';

  if (userRole !== 'admin') {
    return NextResponse.json({ error: 'Role required: admin' }, { status: 403 });
  }

  return NextResponse.json({
    message: 'Admin dashboard data',
    userRole: userRole
  });
}