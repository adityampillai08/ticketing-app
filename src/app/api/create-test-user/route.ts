import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  if (process.env.DEMO_MODE !== 'true' && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  }

  try {
    const { email, password, role } = await request.json();
    const supa = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    if (role === 'volunteer' || role === 'admin') {
      await supa.from('staff_emails').upsert({ email: email.toLowerCase(), role });
    }

    const { data, error } = await supa.auth.admin.createUser({
      email,
      password: password || 'TestPass123!',
      email_confirm: true
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, user: data.user });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}