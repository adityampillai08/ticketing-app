import { NextResponse } from 'next/server';
import { serviceClient, getUserAndRole } from '@/lib/supabase-server';

export async function POST(request: Request) {
  // Get staff user and role from session cookies (never from request body)
  const { user, role } = await getUserAndRole();

  if (!user) {
    return NextResponse.json({ success: false, error: 'Please log in' }, { status: 401 });
  }

  // Must be volunteer or admin
  if (role !== 'volunteer' && role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Access denied: volunteer or admin role required' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const token = String(body.token || '').trim(); // Trim spaces from typed codes

  if (!token) {
    return NextResponse.json({ success: false, error: 'Token is required' }, { status: 400 });
  }

  // Call check_in with staff_id from server session
  const { data, error } = await serviceClient().rpc('check_in', {
    p_token: token,
    p_staff_id: user.id,
  });

  if (error) {
    console.error('check_in failed:', error.message);
    return NextResponse.json({ success: false, error: 'server_error' }, { status: 500 });
  }

  return NextResponse.json(data, { status: 200 });
}

export const revalidate = 0;