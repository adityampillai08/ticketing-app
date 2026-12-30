import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const load = (f) => parseEnv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const env = load('.env.test.local');
const main = load('.env.local');
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).host === new URL(main.NEXT_PUBLIC_SUPABASE_URL).host) {
  console.error('Refusing: test and main are the same project');
  process.exit(1);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const BASE = 'http://localhost:3000';
const EVENT_ID = '00000000-0000-0000-0000-000000000001';
const made = [];
let studentId, volunteerId, volunteer, student;

function ok({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

// Log in through the app and keep the cookies it returns
async function login(email, password) {
  const res = await fetch(`${BASE}/api/demo/login`, {
    method: 'POST', body: new URLSearchParams({ email, password }), redirect: 'manual',
  });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.ok(cookie, `login failed for ${email}`);
  return cookie;
}

async function scan(token, cookie) {
  const res = await fetch(`${BASE}/api/checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify({ token }),
    redirect: 'manual',
  });
  return { http: res.status, body: await res.json() };
}

const cancelActive = async () => ok(await db.from('bookings').update({ status: 'CANCELLED' })
  .eq('event_id', EVENT_ID).in('status', ['HELD', 'CONFIRMED']));

// A booking and ticket made directly in the TEST database, without payment
async function makeTicket(status = 'CONFIRMED') {
  await cancelActive();
  const booking = ok(await db.from('bookings').insert({
    event_id: EVENT_ID, user_id: studentId, seat_no: 100, status,
    expires_at: new Date(Date.now() + 300000).toISOString(),
  }).select('id').single());
  made.push(booking.id);
  return ok(await db.from('tickets').insert({ booking_id: booking.id }).select('id, token').single());
}

const stored = async (id) => ok(await db.from('tickets')
  .select('checked_in_at, checked_in_by').eq('id', id).single());

before(async () => {
  const idOf = async (email) =>
    ok(await db.from('profiles').select('id').eq('email', email.toLowerCase()).single()).id;
  studentId = await idOf(env.DEMO_STUDENT_EMAIL);
  volunteerId = await idOf(env.DEMO_VOLUNTEER_EMAIL);
  volunteer = await login(env.DEMO_VOLUNTEER_EMAIL, env.DEMO_VOLUNTEER_PASS);
  student = await login(env.DEMO_STUDENT_EMAIL, env.DEMO_STUDENT_PASS);
});

// Delete test bookings (their tickets go too)
after(async () => {
  if (made.length) ok(await db.from('bookings').delete().in('id', made));
});

test('valid ticket is admitted once, second scan is rejected', async () => {
  const t = await makeTicket();
  assert.equal((await scan(t.token, volunteer)).body.status, 'admitted');
  assert.equal((await stored(t.id)).checked_in_by, volunteerId);
  assert.equal((await scan(t.token, volunteer)).body.status, 'already_used');
});

test('two scans at the same moment admit exactly one', async () => {
  const t = await makeTicket();
  const results = await Promise.all([scan(t.token, volunteer), scan(t.token, volunteer)]);
  assert.deepEqual(results.map((r) => r.body.status).sort(), ['admitted', 'already_used']);
});

test('typed code with spaces around it works', async () => {
  const t = await makeTicket();
  assert.equal((await scan(`  ${t.token}  `, volunteer)).body.status, 'admitted');
});

test('unknown code is rejected', async () => {
  assert.equal((await scan('not-a-real-ticket', volunteer)).body.status, 'invalid');
});

test('cancelled booking is rejected and stays unchecked', async () => {
  const t = await makeTicket('CANCELLED');
  assert.equal((await scan(t.token, volunteer)).body.status, 'invalid');
  assert.equal((await stored(t.id)).checked_in_at, null);
});

test('student and logged-out visitor cannot check anyone in', async () => {
  const t = await makeTicket();
  assert.equal((await scan(t.token, student)).http, 403);
  assert.ok([401, 403].includes((await scan(t.token)).http));
  assert.equal((await stored(t.id)).checked_in_at, null);
});
