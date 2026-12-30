// Creates filler-1..98@demo.local for the "fill seats" demo tool. Safe to run again.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
console.log('Creating filler accounts on', url);
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

for (let i = 1; i <= 98; i++) {
  const { error } = await db.auth.admin.createUser({
    email: `filler-${i}@demo.local`, password: randomUUID(), email_confirm: true,
  });
  if (error && error.code !== 'email_exists') throw error;
}
console.log('Done');
