import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

// Knows who is logged in. Reads and writes the standard Supabase cookies.
export async function sessionClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Pages cannot set cookies. Route handlers can.
          }
        },
      },
    }
  );
}

// Full database access. Server only, never carries the user's login.
export function serviceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

// Helper for pages and route handlers: gets the current user and their role from profiles.
// Uses sessionClient() so cookies are properly handled (saves session for route handlers).
// Returns { user, role } where role is 'attendee', 'volunteer', 'admin', or null if not logged in.
export async function getUserAndRole() {
  const supabase = await sessionClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, role: null as 'attendee' | 'volunteer' | 'admin' | null };
  }

  const supabaseService = serviceClient();
  const { data: profile } = await supabaseService
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  return { user, role: profile?.role as 'attendee' | 'volunteer' | 'admin' || null };
}