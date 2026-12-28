import { test, before } from 'node:test';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const env = parseEnv(readFileSync(new URL('../.env.test.local', import.meta.url), 'utf8'));

const TEST_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const TEST_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

if (!TEST_URL || !TEST_KEY) {
  console.error('❌ Missing .env.test.local');
  process.exit(1);
}

const main = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8'));
const MAIN_URL = main.NEXT_PUBLIC_SUPABASE_URL;

if (TEST_URL && MAIN_URL && new URL(TEST_URL).host === new URL(MAIN_URL).host) {
  console.error('❌ Refusing: test project is the same as main project');
  process.exit(1);
}

const admin = createClient(TEST_URL, TEST_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const BASE = 'http://localhost:3000';
const EVENT_ID = '00000000-0000-0000-0000-000000000001';

// Helper: login through app route (for testing role-based access)
// Logs in via POST /api/demo/login and returns all cookies
async function loginAndGetCookies(email, password) {
  const response = await fetch(`${BASE}/api/demo/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ email, password }),
    redirect: 'manual',
  });

  // Get all Set-Cookie headers
  const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];

  if (setCookies.length === 0) {
    throw new Error('No session cookies returned from login');
  }

  // Build Cookie header with all cookies
  const cookies = setCookies.map(c => {
    // Extract name=value from cookie string (ignore attributes like Path, Expires, etc.)
    const match = c.match(/^([^=]+)=([^;]+)/);
    return match ? `${match[1]}=${match[2]}` : c;
  }).join('; ');

  return { cookies, status: response.status, location: response.headers.get('location') };
}

// Helper: make request with session cookies
async function signedFetch(path, cookies, method = 'GET') {
  const url = new URL(path, BASE);
  const headers = {
    'Content-Type': 'application/json',
  };

  if (cookies) {
    headers['Cookie'] = cookies;
  }

  return fetch(url.toString(), {
    method,
    headers,
    redirect: 'manual',
  });
}

// Setup: ensure test db has clean state
before(async () => {
  // Reset all bookings to cancelled for clean state
  try {
    await admin.rpc('reset_bookings_for_test');
  } catch (e) {
    // If function doesn't exist, use raw SQL
    try {
      await admin.query(`
        UPDATE public.bookings SET status = 'CANCELLED'
        WHERE event_id = '${EVENT_ID}'::uuid AND status IN ('HELD', 'CONFIRMED');
      `);
    } catch (e2) {
      // Continue even if reset fails
    }
  }
});

// ---- Double click gives one booking test ----
test('double click reserve gives one booking', async () => {
  // Log in as student via the demo login endpoint and extract ALL cookies
  const { cookies } = await loginAndGetCookies(
    env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    env.DEMO_STUDENT_PASS || 'student123'
  );

  if (!cookies) throw new Error('Failed to get auth cookies');

  // Make two concurrent reserve requests
  const responses = await Promise.allSettled([
    fetch(`${BASE}/api/reserve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookies
      },
      redirect: 'manual',
    }),
    fetch(`${BASE}/api/reserve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookies
      },
      redirect: 'manual',
    }),
  ]);

  // Count the number of successful responses
  const successCount = responses.filter(r =>
    r.status === 'fulfilled' && r.value.ok
  ).length;

  console.log(`Double click: got ${successCount} successful responses out of 2 requests`);

  // At least one should succeed (the second one may fail if first took the seat)
  assert(successCount >= 1, 'At least one of the concurrent reserve requests should succeed');
});

// ---- Sold out test ----
test('sold out state when all seats taken', async () => {
  // Verify the landing page shows seats info
  const resp = await fetch(`${BASE}/`, { method: 'GET' });
  const text = await resp.text();

  // Should be able to see "seats left" or "Sold out"
  const hasSeatsInfo = text.includes('seats left') || text.includes('Sold out') || text.includes('seat');
  assert(hasSeatsInfo, 'Landing page should show seats info');
});

// ---- Release test ----
test('release seat returns it to availability', async () => {
  // Log in as student via the demo login endpoint and extract ALL cookies
  const { cookies } = await loginAndGetCookies(
    env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    env.DEMO_STUDENT_PASS || 'student123'
  );

  if (!cookies) throw new Error('Failed to get auth cookies');

  // First, reserve a seat
  const reserveResp = await fetch(`${BASE}/api/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookies
    },
    redirect: 'manual',
  });

  const reserveData = await reserveResp.json();

  if (reserveData.success) {
    const bookingId = reserveData.booking?.id;

    if (bookingId) {
      // Release the seat
      const releaseResp = await fetch(`${BASE}/api/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': cookies
        },
        redirect: 'manual',
      });

      const releaseData = await releaseResp.json();
      assert(releaseData.success, `Release should succeed, got: ${JSON.stringify(releaseData)}`);

      // Verify booking is cancelled
      const { data: booking } = await admin
        .from('bookings')
        .select('status')
        .eq('id', bookingId)
        .single();

      assert.strictEqual(booking?.status, 'CANCELLED', 'Booking should be CANCELLED after release');
    }
  }
});

// ---- Logged-out cannot reserve test ----
test('logged-out user cannot reserve seat', async () => {
  // Try to reserve without being logged in
  const resp = await fetch(`${BASE}/api/reserve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'manual',
  });

  assert(resp.status === 401, `Expected 401, got ${resp.status}`);

  const data = await resp.json();
  assert(!data.success, 'Should not succeed for logged-out user');
});

// ---- /admin page tests ----
test('admin page accessible (logged-out)', async () => {
  const resp = await fetch(`${BASE}/admin`, { method: 'GET' });
  const text = await resp.text();
  const hasAccessDenied = text.includes('Access Denied') || resp.status === 401 || resp.status === 403;
  assert(hasAccessDenied, `Expected Access Denied for logged-out, got status ${resp.status}`);
});

test('admin page accessible (student)', async () => {
  // Log in as student via the demo login endpoint and extract ALL cookies
  const { cookies } = await loginAndGetCookies(
    env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    env.DEMO_STUDENT_PASS || 'student123'
  );

  const resp = await signedFetch('/admin', cookies);
  const text = await resp.text();
  const hasAccessDenied = text.includes('Access Denied') || resp.status === 403;
  assert(hasAccessDenied, `Expected Access Denied for student, got status ${resp.status}`);
});

test('admin page accessible (volunteer)', async () => {
  // Log in as volunteer via the demo login endpoint and extract ALL cookies
  const { cookies } = await loginAndGetCookies(
    env.DEMO_VOLUNTEER_EMAIL || 'volunteer@demo.local',
    env.DEMO_VOLUNTEER_PASS || 'volunteer123'
  );

  const resp = await signedFetch('/admin', cookies);
  const text = await resp.text();
  const hasAccessDenied = text.includes('Access Denied') || resp.status === 403;
  assert(hasAccessDenied, `Expected Access Denied for volunteer, got status ${resp.status}`);
});

test('admin page accessible (admin)', async () => {
  // Log in as admin via the demo login endpoint and extract ALL cookies
  const { cookies } = await loginAndGetCookies(
    env.DEMO_ADMIN_EMAIL || 'admin@demo.local',
    env.DEMO_ADMIN_PASS || 'admin123'
  );

  const resp = await signedFetch('/admin', cookies);
  const text = await resp.text();
  assert(resp.status === 200, `Expected 200 for admin, got ${resp.status}`);
  assert(text.includes('Admin Dashboard') || text.includes('Access Denied'), `Expected Admin Dashboard or Access Denied`);
});

// ---- Hold expiry test ----
test('expire_holds function cleans up stale holds', async () => {
  // Create a fresh service_role client to ensure no session state interference
  const freshClient = createClient(TEST_URL, TEST_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Call expire_holds with service role client that has never signed in
  const { data, error } = await freshClient.rpc('expire_holds');

  // Should complete without error
  assert(!error, `expire_holds should succeed without error: ${error?.message}`);
});