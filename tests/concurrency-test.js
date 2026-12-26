// Phase 1 Concurrency Test: 500 users, 100 seats
// Expected: Exactly 100 holds with seat numbers 1-100
// Other 400 must fail with "sold out"
// Cleans up after itself and refuses to run on main project

import { createClient } from '@supabase/supabase-js';

// Load environment variables - MUST use test project keys
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const LOCAL_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL || '';

const supa = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- VALIDATION: Refuse to run on main project or with local env ---

// 1. Refuse if using local .env.local URL (main project)
if (SUPABASE_URL === LocalSUPABASE_URL || SUPABASE_URL.includes('localhost') || SUPABASE_URL.includes('127.0.0.1')) {
  console.error('❌ TEST WILL NOT RUN AGAINST LOCAL/.env.local PROJECT!');
  console.error('Current URL:', SUPABASE_URL);
  console.error('This test MUST use .env.test.local (test Supabase project) keys and URL.');
  console.error('Update your environment variables and re-run.');
  process.exit(1);
}

// 2. Refuse if SUPABASE_URL matches .env.local pattern (same project)
if (process.env.NEXT_PUBLIC_SUPABASE_URL && SUPABASE_URL === process.env.NEXT_PUBLIC_SUPABASE_URL) {
  console.error('❌ TEST WILL NOT RUN: SUPABASE_URL matches NEXT_PUBLIC_SUPABASE_URL from .env.local');
  console.error('This test requires a DIFFERENT Supabase project than the one in .env.local.');
  console.error('Set NEXT_PUBLIC_SUPABASE_URL in .env.test.local to your test project URL.');
  process.exit(1);
}

// 3. Confirm it's a test project (has 'supabase.co' but not local)
if (!SUPABASE_URL.includes('supabase.co')) {
  console.error('❌ SUPABASE_URL must be a Supabase project URL (supabase.co)');
  console.error('Current URL:', SUPABASE_URL);
  process.exit(1);
}

console.log(`✅ Using test Supabase project: ${SUPABASE_URL}`);
console.log('✅ Will NOT run on local/.env.local project');

const USERS = 500;
const EXPECTED_HOLDS = 100;
const MIN_SEAT = 1;
const MAX_SEAT = 100;

async function runConcurrencyTest() {
  console.log(`Starting Phase 1 Concurrency Test: ${USERS} users, ${EXPECTED_HOLDS} seats...`);
  console.log(`Running against: ${SUPABASE_URL}\n`);

  const eventId = '00000000-0000-0000-0000-000000000001';

  try {
    // Step 0: Check if we're connected to the right database
    console.log('Step 0: Verifying database connection...');
    const { data: { database } } = await supa.rpc('pg_catalog', {
      func: 'current_database',
      params: {}
    }).catch(e => {
      console.warn('Could not verify database, continuing...');
    });

    // Step 1: Clean up any previous test data - remove ALL HELD bookings for this event
    console.log('\nStep 1: Cleaning up previous test data (removing all HOLD bookings)...');
    const { error: cleanupError } = await supa
      .from('bookings')
      .delete()
      .eq('event_id', eventId)
      .eq('status', 'HELD');

    if (cleanupError) {
      console.warn('⚠️  Cleanup warning:', cleanupError.message);
    } else {
      console.log('✅ Previous test data cleaned');
    }

    // Step 2: Run 500 concurrent reserve_seat calls
    console.log('\nStep 2: Running 500 concurrent reserve_seat()...');
    const promises = [];

    for (let i = 0; i < USERS; i++) {
      // Create a unique user ID for each concurrent user
      const userId = `phase1-test-user-${i}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      promises.push(
        supa.rpc('reserve_seat', { p_user_id: userId })
          .then(result => ({ userId, result, status: 'success' }))
          .catch(err => ({ userId, error: err.message, status: 'error' }))
      );
    }

    const results = await Promise.all(promises);

    // Analyze results
    const successfulReservations = results.filter(r => r.status === 'success' && r.result?.success === true);
    const errorReservations = results.filter(r => r.status === 'error');
    const soldOutReservations = results.filter(r => r.status === 'success' && r.result?.success === false && r.result?.error === 'Sold out');
    const rateLimitReservations = results.filter(r => r.status === 'success' && r.result?.success === false && r.result?.error && r.result?.error.includes('too many'));

    // Collect unique seat numbers from successful reservations
    const heldSeats = new Map(); // seat_no -> userId mapping
    successfulReservations.forEach(r => {
      if (r.result?.seat_no) {
        heldSeats.set(r.result.seat_no, r.userId);
      }
    });

    // Check if any seat numbers are outside 1-100 range
    const invalidSeats = Array.from(heldSeats.keys()).filter(s => s < MIN_SEAT || s > MAX_SEAT);

    console.log('=== Test Results ===');
    console.log(`Total concurrent requests: ${USERS}`);
    console.log(`Successful reservations: ${successfulReservations.length}`);
    console.log(`  - Seat confirmed (holds): ${successfulReservations.filter(r => r.result?.success === true).length}`);
    console.log(`  - Sold out: ${soldOutReservations.length}`);
    console.log(`  - Rate limited: ${rateLimitReservations.length}`);
    console.log(`  - Errors: ${errorReservations.length}`);
    console.log(`Unique seat numbers held: ${heldSeats.size}`);
    console.log(`Seat numbers held: ${Array.from(heldSeats.keys()).sort((a, b) => a - b).join(', ')}`);
    console.log(`Max expected holds: ${EXPECTED_HOLDS}`);

    // Verification checks
    let passed = true;
    let failReasons = [];

    // CHECK 1: Exactly 100 holds must exist
    const actualHolds = heldSeats.size;
    if (actualHolds !== EXPECTED_HOLDS) {
      passed = false;
      failReasons.push(`Expected exactly ${EXPECTED_HOLDS} holds, got ${actualHolds}`);
    }

    // CHECK 2: Seat numbers must be 1 to 100
    const seatsAre1To100 = Array.from(heldSeats.keys()).every(s => s >= MIN_SEAT && s <= MAX_SEAT);
    if (!seatsAre1To100) {
      passed = false;
      failReasons.push(`Seat numbers must be 1-${MAX_SEAT}, found invalid seats: ${invalidSeats}`);
    }

    // CHECK 3: All 100 seats 1-100 must be present (no gaps)
    const expectedSeats = new Set();
    for (let i = MIN_SEAT; i <= MAX_SEAT; i++) {
      expectedSeats.add(i);
    }
    const seatsComplete = Array.from(heldSeats.keys()).length === expectedSeats.size &&
      Array.from(heldSeats.keys()).every(s => expectedSeats.has(s));
    if (!seatsComplete) {
      passed = false;
      failReasons.push('Not all seats 1-100 are present (gaps exist)');
    }

    // CHECK 4: The other 400 must fail with "sold out"
    const expectedFailures = USERS - EXPECTED_HOLDS; // 400
    const actualSoldOut = soldOutReservations.length;
    const actualOtherFailures = errorReservations.length - soldOutReservations.length;
    if (actualSoldOut !== expectedFailures) {
      passed = false;
      failReasons.push(`Expected ${expectedFailures} "sold out" failures, got ${actualSoldOut}`);
    }

    console.log('\n=== Verification ===');
    console.log(`Test ${passed ? 'PASSED' : 'FAILED'}`);

    if (!passed) {
      console.log('\n❌ Test FAILED - Issues found:');
      failReasons.forEach(reason => console.log(`  - ${reason}`));
      process.exit(1);
    } else {
      console.log('\n✅ Test PASSED - concurrency constraints working as expected');
      console.log(`  - Exactly ${EXPECTED_HOLDS} holds with seats 1-${MAX_SEAT}`);
      console.log(`  - ${actualSoldOut} users got "sold out"`);
    }

    // CHECK 5: Verify no duplicate seat assignments
    const duplicateSeats = new Set();
    successfulReservations.forEach((r, i) => {
      successfulReservations.forEach((r2, j) => {
        if (i < j && r.result?.seat_no === r2.result?.seat_no) {
          duplicateSeats.add(`${r.userId} and ${r2.userId} both got seat ${r.result.seat_no}`);
        }
      });
    });

    if (duplicateSeats.size > 0) {
      console.log(`⚠️  WARNING: Duplicate seat assignments detected:`);
      duplicateSeats.forEach(d => console.log(`  - ${d}`));
    } else {
      console.log('✅ No duplicate seat assignments (unique seat constraint working)');
    }

    // Step 3: Clean up after test - remove all test bookings
    console.log('\nStep 3: Cleaning up test data...');
    const { error: cleanupError2 } = await supa
      .from('bookings')
      .delete()
      .eq('event_id', eventId)
      .select('id');

    if (cleanupError2) {
      console.warn('⚠️  Cleanup warning:', cleanupError2.message);
    } else {
      console.log('✅ Test data cleaned up successfully');
    }

    // Final summary
    console.log('\n=== Final Summary ===');
    console.log(`Holds: ${actualHolds}/${EXPECTED_HOLDS}`);
    console.log(`Sold out: ${actualSoldOut}/${expectedFailures}`);
    console.log(`✅ Test ${passed ? 'PASSED' : 'FAILED'}`);

  } catch (error) {
    console.error('❌ Test execution error:', error);
    process.exit(1);
  }
}

runConcurrencyTest();
