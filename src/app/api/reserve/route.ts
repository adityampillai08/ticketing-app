import { NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Configuration
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;

// Type for reserve_seat function result
type ReserveSeatResult = {
  success: boolean;
  booking_id?: string;
  seat_no?: number;
  expires_at?: string;
  status?: string;
  error?: string;
};

// Helper: call reserve_seat with retry logic
async function callReserveSeat(
  supabase: SupabaseClient,
  userId: string
): Promise<ReserveSeatResult> {
  let lastError = '';

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const { data, error } = await supabase.rpc('reserve_seat', { p_user_id: userId });

      if (error) {
        lastError = error.message;
        if (attempt < MAX_RETRIES - 1) {
          // Exponential backoff with jitter
          const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 500;
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        break;
      }

      // Parse the jsonb result from the function
      if (data) {
        const result = JSON.parse(JSON.stringify(data)) as ReserveSeatResult;
        return result;
      }

      return { success: false, error: 'Unknown error from reserve_seat' };
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'Unknown error';
      if (attempt < MAX_RETRIES - 1) {
        const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 500;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  return { success: false, error: lastError };
}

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
      return NextResponse.json({ success: false, error: 'Please log in to reserve a seat' }, { status: 401 });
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

    // Call reserve_seat
    const result = await callReserveSeat(supabase, user.id);

    if (!result.success) {
      // Check for sold out
      if (result.error?.includes('Sold out')) {
        return NextResponse.json({
          success: false,
          error: 'sold_out',
          message: 'All seats have been booked'
        }, { status: 400 });
      }

      // Check for busy/try again
      if (result.error?.includes('Try again') || result.error?.includes('attempt')) {
        return NextResponse.json({
          success: false,
          error: 'busy',
          message: 'We are busy, trying again...'
        }, { status: 429 });
      }

      return NextResponse.json({
        success: false,
        error: result.error,
        message: result.error
      }, { status: 400 });
    }

    // Success! Return booking info for checkout page
    return NextResponse.json({
      success: true,
      booking: result,
      price_paise: 19900, // Will come from DB in production, hardcoded for now as 199
    });

  } catch (error) {
    console.error('Reserve error:', error);
    return NextResponse.json({
      success: false,
      error: 'server_error',
      message: 'Something went wrong. Please try again.'
    }, { status: 500 });
  }
}

// GET not allowed
export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}