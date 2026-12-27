import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const type = url.searchParams.get('type') || 'student';

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Generate OAuth URL for Google
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: 'http://localhost:3000/api/auth/callback'
    }
  });

  if (error) {
    console.error('OAuth error:', error);
    return NextResponse.redirect(new URL('/login', 'http://localhost:3000'));
  }

  // Set a temporary cookie with the login type
  const response = NextResponse.redirect(data?.url || '/login');
  response.cookies.set('login_type', type, {
    maxAge: 120, // 2 minutes
    httpOnly: true,
    sameSite: 'lax'
  });

  return response;
}