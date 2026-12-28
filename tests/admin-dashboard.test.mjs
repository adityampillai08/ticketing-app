import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const env = parseEnv(readFileSync(new URL('../.env.test.local', import.meta.url), 'utf8'));
const main = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8'));

const TEST_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const TEST_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const MAIN_URL = main.NEXT_PUBLIC_SUPABASE_URL;

if (!TEST_URL || !TEST_KEY) { console.error('Missing .env.test.local'); process.exit(1); }
if (new URL(TEST_URL).host === new URL(MAIN_URL).host) { console.error('Refusing: same project'); process.exit(1); }

const BASE = 'http://localhost:3000';

async function loginAndGetCookies(email, password) {
  const response = await fetch(`${BASE}/api/demo/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ email, password }),
    redirect: 'manual',
  });

  const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  if (setCookies.length === 0) {
    throw new Error('No session cookies returned from login');
  }

  const cookies = setCookies.map(c => {
    const match = c.match(/^([^=]+)=([^;]+)/);
    return match ? `${match[1]}=${match[2]}` : c;
  }).join('; ');

  return { cookies, status: response.status, location: response.headers.get('location') };
}

async function signedFetch(path, cookies) {
  const url = new URL(path, BASE);
  const headers = { 'Content-Type': 'application/json' };
  if (cookies) headers['Cookie'] = cookies;
  return fetch(url.toString(), { method: 'GET', headers, redirect: 'manual' });
}

test('student cannot access admin dashboard API', async () => {
  const { cookies } = await loginAndGetCookies(
    env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    env.DEMO_STUDENT_PASS || 'student123'
  );
  const resp = await signedFetch('/api/admin', cookies);
  assert([401, 403].includes(resp.status), `Expected 401/403 for student, got ${resp.status}`);
});

test('volunteer cannot access admin dashboard API', async () => {
  const { cookies } = await loginAndGetCookies(
    env.DEMO_VOLUNTEER_EMAIL || 'volunteer@demo.local',
    env.DEMO_VOLUNTEER_PASS || 'volunteer123'
  );
  const resp = await signedFetch('/api/admin', cookies);
  assert([401, 403].includes(resp.status), `Expected 401/403 for volunteer, got ${resp.status}`);
});

test('admin can access admin dashboard API and see seats data', async () => {
  const { cookies } = await loginAndGetCookies(
    env.DEMO_ADMIN_EMAIL || 'admin@demo.local',
    env.DEMO_ADMIN_PASS || 'admin123'
  );
  const resp = await signedFetch('/api/admin', cookies);
  assert.strictEqual(resp.status, 200, `Expected 200 for admin, got ${resp.status}`);
  const data = await resp.json();
  assert(typeof data.seatsTaken === 'number', 'Should have seatsTaken number');
  assert(typeof data.seatsLeft === 'number', 'Should have seatsLeft number');
  assert(Array.isArray(data.bookings), 'Should have bookings array');
});
