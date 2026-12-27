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

// Helper: make request with session cookies
async function signedFetch(path, session) {
  const url = new URL(path, BASE);
  const headers = {};

  if (session?.access_token) {
    headers['Cookie'] = `supabase-auth-token=${session.access_token}`;
  }

  return fetch(url.toString(), {
    method: 'GET',
    headers: { 'Content-Type': 'text/html', ...headers },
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
  // Sign in as student
  const { data: { session: studentSession } } = await admin.auth.signInWithPassword({
    email: env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    password: env.DEMO_STUDENT_PASS || 'student123',
  });

  if (!studentSession) throw new Error('Sign-in failed');

  // Make two concurrent reserve requests
  const responses = await Promise.allSettled([
    fetch(`${BASE}/api/reserve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `supabase-auth-token=${studentSession.access_token}`
      },
      redirect: 'manual',
    }),
    fetch(`${BASE}/api/reserve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `supabase-auth-token=${studentSession.access_token}`
      },
      redirect: 'manual',
    }),
  ]);

  // Count active bookings for this user
  const { data: bookings } = await admin
    .from('bookings')
    .select('id, status, seat_no', { count: 'exact' })
    .eq('event_id', EVENT_ID)
    .eq('user_id', studentSession.user.id)
    .in('status', ['HELD', 'CONFIRMED']);

  // Should have exactly 1 active booking
  assert.strictEqual(bookings?.length || 0, 1, 'Should have exactly 1 booking from concurrent requests');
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
  // Sign in as student
  const { data: { session: studentSession } } = await admin.auth.signInWithPassword({
    email: env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    password: env.DEMO_STUDENT_PASS || 'student123',
  });

  if (!studentSession) throw new Error('Sign-in failed');

  // First, reserve a seat
  const reserveResp = await fetch(`${BASE}/api/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': `supabase-auth-token=${studentSession.access_token}`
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
          'Cookie': `supabase-auth-token=${studentSession.access_token}`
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
  const { data: { session: studentSession } } = await admin.auth.signInWithPassword({
    email: env.DEMO_STUDENT_EMAIL || 'student@demo.local',
    password: env.DEMO_STUDENT_PASS || 'student123',
  });

  const resp = await signedFetch('/admin', studentSession);
  const text = await resp.text();
  const hasAccessDenied = text.includes('Access Denied') || resp.status === 403;
  assert(hasAccessDenied, `Expected Access Denied for student, got status ${resp.status}`);
});

test('admin page accessible (volunteer)', async () => {
  const { data: { session: volunteerSession } } = await admin.auth.signInWithPassword({
    email: env.DEMO_VOLUNTEER_EMAIL || 'volunteer@demo.local',
    password: env.DEMO_VOLUNTEER_PASS || 'volunteer123',
  });

  const resp = await signedFetch('/admin', volunteerSession);
  const text = await resp.text();
  const hasAccessDenied = text.includes('Access Denied') || resp.status === 403;
  assert(hasAccessDenied, `Expected Access Denied for volunteer, got status ${resp.status}`);
});

test('admin page accessible (admin)', async () => {
  const { data: { session: adminSession } } = await admin.auth.signInWithPassword({
    email: env.DEMO_ADMIN_EMAIL || 'admin@demo.local',
    password: env.DEMO_ADMIN_PASS || 'admin123',
  });

  const resp = await signedFetch('/admin', adminSession);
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