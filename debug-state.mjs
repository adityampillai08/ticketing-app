import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';

const env = JSON.parse(readFileSync('../.env.test.local', 'utf8'));
const supa = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function main() {
  console.log('=== Database State ===');

  // Check profiles
  const { data: profiles, error: pError } = await supa.from('profiles').select('*').limit(5);
  console.log('profiles error:', pError ? pError.message : 'none');
  console.log('profiles count:', profiles ? profiles.length : 0);
  if (profiles) console.log('first 3 profiles:', profiles.slice(0, 3));

  // Check staff_emails
  const { data: staff, error: sError } = await supa.from('staff_emails').select('*').limit(5);
  console.log('staff_emails error:', sError ? sError.message : 'none');
  console.log('staff_emails count:', staff ? staff.length : 0);
  if (staff) console.log('first 3 staff:', staff.slice(0, 3));

  // Check auth users
  const { data: users, error: uError } = await supa.auth.admin.listUsers();
  console.log('users error:', uError ? uError.message : 'none');
  console.log('users count:', users?.users ? users.users.length : 0);
  if (users?.users) console.log('first 3 user emails:', users.users.slice(0, 3).map(u => u.email));

  // Try signing in as student
  console.log('\n=== Sign-in test ===');
  const { data: signIn, error: sInError } = await supa.auth.signInWithPassword({
    email: env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    password: env.DEMO_STUDENT_PASS || 'student123',
  });
  console.log('sign-in error:', sInError ? sInError.message : 'none');
  if (signIn?.user) {
    console.log('signed-in user id:', signIn.user.id);

    // Check profile for this user
    const { data: profile, error: pError2 } = await supa
      .from('profiles')
      .select('role')
      .eq('id', signIn.user.id)
      .single();
    console.log('profile error:', pError2 ? pError2.message : 'none');
    console.log('profile role:', profile ? profile.role : 'null/no profile');
  }
}

main().catch(e => console.error('Fatal:', e));