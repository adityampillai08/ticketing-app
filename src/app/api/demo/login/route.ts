import { NextResponse } from 'next/server';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

export async function POST(request: Request) {
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);

  if (process.env.DEMO_MODE !== 'true') return go('/login?error=demo_off');

  const form = await request.formData();
  const isStudent = form.get('who') === 'student';
  const email = isStudent ? process.env.DEMO_STUDENT_EMAIL : String(form.get('email') ?? '');
  const password = isStudent ? process.env.DEMO_STUDENT_PASS : String(form.get('password') ?? '');
  if (!email || !password) return go('/login?error=missing');

  // Signing in with the cookie client saves the session cookies
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return go('/login?error=wrong_login');

  const { data: profile } = await serviceClient()
    .from('profiles').select('role').eq('id', data.user.id).single();

  if (profile?.role === 'admin') return go('/admin');
  if (profile?.role === 'volunteer') return go('/scan');
  return go('/');
}
