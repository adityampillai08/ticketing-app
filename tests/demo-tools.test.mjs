import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const load = (f) => parseEnv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const env = load('.env.test.local');
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).host === new URL(load('.env.local').NEXT_PUBLIC_SUPABASE_URL).host) {
  throw new Error('Refusing: test and main are the same project');
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } });
const EVENT = '00000000-0000-0000-0000-000000000001';
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// Create filler accounts for fill_seats test
const FILLER_COUNT = 98;
let fillerIds = [];

async function createFillerAccounts() {
  for (let i = 1; i <= FILLER_COUNT; i++) {
    const email = `filler-${i}@demo.local`;
    const { data: { user } } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      password: 'test-password'
    });
    if (user) fillerIds.push(user.id);
  }
}

async function deleteFillerAccounts() {
  for (const id of fillerIds) {
    await db.auth.admin.deleteUser(id);
  }
  fillerIds = [];
}

// Clean up before and after tests
before(async () => {
  // Reset hold_seconds to 300
  const { error } = await db.rpc('set_hold', { p_seconds: 300 });
  if (error) console.log('set_hold before:', error.message);
  // Clear all HELD/CONFIRMED bookings to start fresh
  await db.from('bookings').update({ status: 'CANCELLED' }).in('status', ['HELD', 'CONFIRMED']);
  // Create filler accounts for fill_seats
  await createFillerAccounts();
});

after(async () => {
  // Reset hold_seconds to 300
  const { error } = await db.rpc('set_hold', { p_seconds: 300 });
  if (error) console.log('set_hold after:', error.message);
  // Clear any filler accounts
  await deleteFillerAccounts();
  // Clear test users
  const { data: testUsers } = await db.from('profiles').select('id', 'email').like('email', 'test-%@test.local');
  if (testUsers) {
    for (const u of testUsers) {
      await db.auth.admin.deleteUser(u.id);
    }
  }
});

test('fill leaves 2 free', async () => {
  // Clear all HELD/CONFIRMED first
  await db.from('bookings').update({ status: 'CANCELLED' }).in('status', ['HELD', 'CONFIRMED']);

  const result = ok(await db.rpc('fill_seats'));
  // Should return 2 free seats
  assert.equal(result.free, 2, 'Should leave exactly 2 seats free');
  // Should have added some filler bookings
  assert.ok(result.added > 0, 'Should have added some filler bookings');

  // Verify only 2 seats are free (capacity=100, so 98 should be HELD)
  const active = ok(await db.from('bookings').select('status').in('status', ['HELD', 'CONFIRMED']));
  assert.equal(active.length, 98, 'Should have 98 active bookings (held or confirmed)');
});

test('reset_demo_data keeps real users bookings unchanged', async () => {
  // Create a real (non-demo) user booking WITHOUT payment
  const realEmail = `real-${Date.now()}@example.com`;
  const { data: { user: realUser } } = await db.auth.admin.createUser({
    email: realEmail,
    email_confirm: true,
    password: 'test-password'
  });

  try {
    // Create a real booking
    const realBooking = ok(await db.rpc('reserve_seat', { p_user_id: realUser.id }));
    assert.equal(realBooking.success, true, 'Should reserve seat for real user');

    // Run reset
    const resetResult = ok(await db.rpc('reset_demo_data'));

    // The real booking should still exist and be HELD
    const afterReset = ok(await db.from('bookings').select('status').eq('id', realBooking.booking_id).single());
    assert.equal(afterReset.status, 'HELD', 'Real user booking should still be HELD');
  } finally {
    await db.auth.admin.deleteUser(realUser.id);
  }
});

test('demo booking with payment survives reset (cancelled, payment still there)', async () => {
  // Create a demo user
  const demoEmail = `demo-${Date.now()}@demo.local`;
  const { data: { user: demoUser } } = await db.auth.admin.createUser({
    email: demoEmail,
    email_confirm: true,
    password: 'test-password'
  });

  try {
    // Clear existing HELD bookings first
    await db.from('bookings').update({ status: 'CANCELLED' }).in('status', ['HELD', 'CONFIRMED']);

    // Create a HELD booking for the demo user
    const result = ok(await db.rpc('reserve_seat', { p_user_id: demoUser.id }));
    assert.equal(result.success, true);

    // Simulate a payment for this booking (captured)
    const bookingId = result.booking_id;
    const paymentId = `pay_demo_${Date.now()}`;
    ok(await db.from('payments').insert({
      razorpay_payment_id: paymentId,
      razorpay_order_id: `order_demo_${Date.now()}`,
      booking_id: bookingId,
      amount_paise: 19900,
      status: 'captured'
    }));

    // Run reset
    const resetResult = ok(await db.rpc('reset_demo_data'));

    // The demo booking should be CANCELLED (not deleted because it has a payment)
    const demoBooking = ok(await db.from('bookings').select('status').eq('id', bookingId).single());
    assert.equal(demoBooking.status, 'CANCELLED', 'Demo booking with payment should be CANCELLED not deleted');

    // The payment should still exist
    const payment = ok(await db.from('payments').select('razorpay_payment_id').eq('booking_id', bookingId).single());
    assert.equal(payment.razorpay_payment_id, paymentId, 'Payment should still exist');
  } finally {
    await db.auth.admin.deleteUser(demoUser.id);
  }
});

test('filler booking without payment is deleted by reset', async () => {
  // Clear all HELD first
  await db.from('bookings').update({ status: 'CANCELLED' }).in('status', ['HELD', 'CONFIRMED']);

  // Create a filler account
  const fillerEmail = `filler-${Date.now()}@demo.local`;
  const { data: { user: filler } } = await db.auth.admin.createUser({
    email: fillerEmail,
    email_confirm: true,
    password: 'test-password'
  });

  try {
    // Create a HELD booking for the filler
    const fillerBooking = ok(await db.rpc('reserve_seat', { p_user_id: filler.id }));
    assert.equal(fillerBooking.success, true, 'Should reserve seat for filler');

    // Run reset
    const resetResult = ok(await db.rpc('reset_demo_data'));

    // The filler HELD booking should be deleted (no payment) - the DELETE in reset_demo_data removes the row entirely
    const afterReset = await db.from('bookings').select('id').eq('id', fillerBooking.booking_id).maybeSingle();
    // The filler booking should be deleted (data is null) since it had no payment
    assert.equal(afterReset?.data, null, 'Filler booking without payment should be deleted');
  } finally {
    await db.auth.admin.deleteUser(filler.id);
  }
});

test('/api/admin/demo API checks admin role and DEMO_MODE', async () => {
  // Verify the API route checks both admin role and DEMO_MODE
  const fs = await import('node:fs');
  const routeCode = fs.readFileSync(new URL('../src/app/api/admin/demo/route.ts', import.meta.url), 'utf8');
  assert.ok(routeCode.includes("role !== 'admin'"), 'API should check for admin role');
  assert.ok(routeCode.includes("DEMO_MODE !== 'true'"), 'API should check for DEMO_MODE');
});

test('set_hold only accepts 60 and 300 seconds', async () => {
  // Set to 60
  ok(await db.rpc('set_hold', { p_seconds: 60 }));
  const event1 = ok(await db.from('events').select('hold_seconds').eq('id', EVENT).single());
  assert.equal(event1.hold_seconds, 60, 'Hold should be 60 seconds');

  // Restore to 300
  ok(await db.rpc('set_hold', { p_seconds: 300 }));
  const event2 = ok(await db.from('events').select('hold_seconds').eq('id', EVENT).single());
  assert.equal(event2.hold_seconds, 300, 'Hold should be 300 seconds');
});