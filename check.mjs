// State check script
import { createClient } from '@supabase/supabase-js';

const { parseEnv } = await import('node:util');
const env = parseEnv(readFileSync('C:\\Projects\\Ticketing App\\.env.test.local', 'utf8'));

const supa = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function main() {
  console.log('profiles:', await supa.from('profiles').select('*').limit(3).then(r => r.data).catch(e => 'error: ' + e.message));
  const staff = await supa.from('staff_emails').select('*').limit(3).then(r => r.data).catch(e => 'error: ' + e.message);
  console.log('staff_emails:', staff);

  const { data: user } = await supa.auth.signInWithPassword({
    email: env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    password: env.DEMO_STUDENT_PASS || 'student123',
  });
  console.log('signed in user:', user ? user.id : 'failed');

  if (user) {
    const profile = await supa.from('profiles').select('role').eq('id', user.id).single();
    console.log('profile role:', profile.data?.role || 'no profile');
  }
}

main().catch(e => console.error('fatal', e));