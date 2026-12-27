import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Configuration
const EVENT_ID = '00000000-0000-0000-0000-000000000001';

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Get session from cookie
    const cookieHeader = request.headers.get('cookie') || '';
    const match = cookieHeader.match(/supabase-auth-token=([^;]+)/);
    const accessToken = match ? decodeURIComponent(match[1]) : null;

    if (!accessToken) {
      return NextResponse.json({ success: false, error: 'Please log in' }, { status: 401 });
    }

    // Get user from access token
    const client = createClient(
      supabaseUrl,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      }
    );

    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Invalid session' }, { status: 401 });
    }

    // Call release_hold function
    const { data, error } = await supabase.rpc('release_hold', {
      p_user_id: user.id,
      p_event_id: EVENT_ID,
    });

    if (error) {
      console.error('Release hold error:', error);
      return NextResponse.json({
        success: false,
        error: error.message
      }, { status: 400 });
    }

    return NextResponse.json(data);

  } catch (error) {
    console.error('Release error:', error);
    return NextResponse.json({
      success: false,
      error: 'server_error',
      message: 'Something went wrong'
    }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}