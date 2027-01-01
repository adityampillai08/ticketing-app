import { test, after, before } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { handleEvent, processRefunds, reconcile } from '../src/lib/payments.ts';

const load = (f) => parseEnv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const env = load('.env.test.local');
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).host === new URL(load('.env.local').NEXT_PUBLIC_SUPABASE_URL).host) {
  throw new Error('Refusing: test and main are the same project');
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } });
const made = [];
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// Create a dedicated test user that won't be affected by reset_demo_data
// (which only affects users with email matching *@demo.local)
let testUserId = null;

async function getOrCreateTestUser() {
  if (testUserId) return testUserId;

  const email = 'payment-logic-test@test.local';
  // Try to find existing user
  const { data: existingProfile } = await db.from('profiles').select('id').eq('email', email).single().maybeSingle();

  if (existingProfile) {
    testUserId = existingProfile.id;
    return testUserId;
  }

  // Create new user
  const { data: { user } } = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    password: 'test-password'
  });
  testUserId = user.id;
  return testUserId;
}

async function hold() {
  const userId = await getOrCreateTestUser();
  // Only cancel this user's bookings, not all bookings (to avoid affecting other tests)
  ok(await db.from('bookings').update({ status: 'CANCELLED' }).eq('user_id', userId).in('status', ['HELD', 'CONFIRMED']));
  const order = `order_test_${Date.now()}`;
  const b = ok(await db.from('bookings').insert({
    event_id: '00000000-0000-0000-0000-000000000001', user_id: userId, seat_no: 100,
    razorpay_order_id: order, expires_at: new Date(Date.now() + 300000).toISOString(),
  }).select('id').single());
  made.push(b.id);
  return { id: b.id, order, payment: { id: `pay_${order}`, order_id: order, amount: 19900, status: 'captured' } };
}
const status = async (id) => ok(await db.from('bookings').select('status').eq('id', id).single()).status;
const paid = async (id) => ok(await db.from('payments').select('status').eq('razorpay_payment_id', id).single()).status;
const event = (name, payment) => ({ event: name, payload: { payment: { entity: payment } } });

before(async () => {
  // Ensure test user exists
  await getOrCreateTestUser();
});

after(async () => { ok(await db.from('bookings').delete().in('id', made)); });

test('captured webhook confirms once, even when repeated', async () => {
  const h = await hold();
  await handleEvent(db, event('payment.captured', h.payment));
  await handleEvent(db, event('order.paid', h.payment));
  assert.equal(await status(h.id), 'CONFIRMED');
  assert.equal(ok(await db.from('tickets').select('id').eq('booking_id', h.id)).length, 1);
});

test('failed payment changes nothing', async () => {
  const h = await hold();
  await handleEvent(db, event('payment.failed', { ...h.payment, status: 'failed' }));
  assert.equal(await status(h.id), 'HELD');
});

test('wrong amount is refunded, and a failed refund is retried', async () => {
  const h = await hold();
  await handleEvent(db, event('payment.captured', { ...h.payment, amount: 100 }));
  assert.equal(await status(h.id), 'HELD');
  const keys = [];
  let fail = true;
  const rz = { refundPayment: async (id, key) => {
    if (id !== h.payment.id) return { id: `rfnd_${id}`, status: 'processed' };
    keys.push(key);
    if (fail) throw new Error('network');
    return { id: `rfnd_${id}`, status: 'processed' };
  } };
  await processRefunds(db, rz);
  await processRefunds(db, rz); // still claimed, so no second call
  assert.equal(keys.length, 1);
  ok(await db.from('payments').update({ refund_claimed_at: new Date(0).toISOString() })
    .eq('razorpay_payment_id', h.payment.id));
  fail = false;
  await processRefunds(db, rz);
  assert.deepEqual(keys, [h.payment.id, h.payment.id]);
  assert.equal(await paid(h.payment.id), 'refunded');
});

test('reconcile confirms a payment that no webhook reported', async () => {
  const h = await hold();
  await reconcile(db, {
    fetchOrderPayments: async (order) => (order === h.order ? [h.payment] : []),
    refundPayment: async (id) => ({ id: `rfnd_${id}`, status: 'processed' }),
  });
  assert.equal(await status(h.id), 'CONFIRMED');
});