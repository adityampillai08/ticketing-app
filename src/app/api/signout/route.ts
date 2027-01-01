import { NextResponse } from 'next/server';
import { sessionClient } from '@/lib/supabase-server';

export async function POST(request: Request) {
  const supabase = await sessionClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error('Sign out error:', error.message);
  }

  return NextResponse.redirect(new URL('/', request.url), 303);
}