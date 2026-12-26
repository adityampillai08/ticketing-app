import { createClient } from '@supabase/supabase-js';

// Create a server-side supabase client with the service role key
// This is used for API routes that need to check roles and permissions
export function createServerSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Role verification helper for API routes
export async function verifyRole(requiredRole: 'attendee' | 'volunteer' | 'admin') {
  const supabase = createServerSupabase();
  const { data: { user} } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, role: null, redirect: '/login' };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  const userRole = profile?.role || 'attendee';

  if (userRole < requiredRole) {
    return { success: false, role: userRole, redirect: '/denied' };
  }

  return { success: true, role: userRole, redirect: null };
}