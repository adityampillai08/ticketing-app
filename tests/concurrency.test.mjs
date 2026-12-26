// 500 real users race for 100 seats. Runs only against the TEST Supabase project.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const EVENT = '00000000-0000-0000-0000-000000000001';
const USERS = 500;
const SEATS = 100;

const env = (file) => parseEnv(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const test = env('.env.test.local');
const main = env('.env.local');
const url = test.NEXT_PUBLIC_SUPABASE_URL;
const key = test.SUPABASE_SERVICE_ROLE_KEY;
const host = (u) => new URL(u).host;

if (!url || !key) throw new Error('.env.test.local needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
if (host(url) === host(main.NEXT_PUBLIC_SUPABASE_URL)) throw new Error('Refusing to run: test and main URLs are the same project');

const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let retries = 0;

// Retrying is safe: reserve_seat returns the same booking for the same user
async function withRetry(fn) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try { res = await fn(); } catch (error) { res = { error }; }
    if (!res.error) return res.data;
    if (attempt === 6) throw new Error(res.error.message);
    retries++;
    await sleep(2 ** attempt * 200 + Math.random() * 500);
  }
}

function check(ok, message) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${message}`);
  if (!ok) process.exitCode = 1;
}

const clearBookings = () => withRetry(() => db.from('bookings').delete().eq('event_id', EVENT));
const reserve = (id) => withRetry(() => db.rpc('reserve_seat', { p_user_id: id }));
const ids = [];

try {
  await clearBookings();
  console.log(`Creating ${USERS} test users...`);
  const run = Date.now();
  for (let i = 0; i < USERS; i += 10) {
    await Promise.all(Array.from({ length: 10 }, async (_, j) => {
      const { user } = await withRetry(() => db.auth.admin.createUser({
        email: `loadtest-${run}-${i + j}@example.com`, email_confirm: true,
      }));
      ids.push(user.id);
    }));
  }

  const same = await Promise.all(Array.from({ length: 10 }, () => reserve(ids[0])));
  check(same.every((r) => r.success) && new Set(same.map((r) => r.booking_id)).size === 1,
    'one user, 10 parallel requests: one booking');
  await clearBookings();

  console.log(`${USERS} users reserving at once...`);
  const results = await Promise.all(ids.map(reserve));
  const won = results.filter((r) => r.success);
  const soldOut = results.filter((r) => r.error === 'Sold out');
  check(won.length === SEATS, `successful holds: ${won.length} (want ${SEATS})`);
  check(soldOut.length === USERS - SEATS, `sold out replies: ${soldOut.length} (want ${USERS - SEATS})`);

  const rows = await withRetry(() => db.from('bookings').select('seat_no,user_id').eq('event_id', EVENT).eq('status', 'HELD'));
  const seats = rows.map((r) => r.seat_no).sort((a, b) => a - b);
  check(rows.length === SEATS, `held rows in database: ${rows.length}`);
  check(seats.length === SEATS && seats.every((s, i) => s === i + 1), 'seats are exactly 1 to 100, none repeated');
  check(new Set(rows.map((r) => r.user_id)).size === SEATS, 'every seat has a different user');
  console.log(`Requests retried: ${retries}`);
} catch (error) {
  console.error('FAIL ', error.message);
  process.exitCode = 1;
} finally {
  console.log('Cleaning up...');
  await clearBookings();
  for (let i = 0; i < ids.length; i += 10) {
    await Promise.all(ids.slice(i, i + 10).map((id) => withRetry(() => db.auth.admin.deleteUser(id))));
  }
  console.log(process.exitCode ? 'TEST FAILED' : 'TEST PASSED');
}
