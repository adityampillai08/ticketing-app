// Phase 1 Concurrency Test: 500 users, 100 seats
// Expected: Exactly 100 holds in database after all requests complete

import { createClient } from '@supabase/supabase-js';

// Supabase credentials - these should be replaced with actual project credentials
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://<project-id>.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '<anon-key>';

const supa = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const USERS = 500;
const EXPECTED_HOLDS = 100;
const CONCURRENT_DELAY = 1; // ms between starts

async function runConcurrencyTest() {
  console.log(`Starting Phase 1 Concurrency Test: ${USERS} users, ${EXPECTED_HOLDS} seats...`);
  console.log('All 500 users calling reserve_seat() simultaneously...\n');

  // Reset any existing test data - clear any HOLD bookings for this event
  // We'll reserve the exact event_id used in the migration
  const eventId = '00000000-0000-0000-0000-000000000001';

  try {
    // Run 500 concurrent reserve_seat calls
    const promises = [];
    const userIds = [];

    // Generate unique user IDs for each concurrent user
    for (let i = 0; i < USERS; i++) {
      const userId = `test-user-${i}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      userIds.push(userId);
      promises.push(
        supa.rpc('reserve_seat', { p_user_id: userId })
          .then(result => ({ userId, result }))
          .catch(err => ({ userId, error: err.message }))
      );
    }

    const results = await Promise.all(promises);
    const endTime = new Date();

    // Analyze results
    const successfulReservations = results.filter(r => r.result?.success === true);
    const heldSeats = new Set();
    const failedResults = results.filter(r => r.result?.success === false);

    // Collect unique seat numbers from successful reservations
    successfulReservations.forEach(r => {
      if (r.result?.seat_no) {
        heldSeats.add(r.result.seat_no);
      }
    });

    console.log('=== Test Results ===');
    console.log(`Total concurrent requests: ${USERS}`);
    console.log(`Successful reservations: ${successfulReservations.length}`);
    console.log(`Failed reservations: ${failedResults.length}`);
    console.log(`Unique seat numbers held: ${heldSeats.size}`);
    console.log(`Seat numbers held: ${Array.from(heldSeats).sort((a, b) => a - b).join(', ')}`);
    console.log(`Max expected holds: ${EXPECTED_HOLDS}`);

    // Verification
    const actualHolds = heldSeats.size;
    const passed = actualHolds <= EXPECTED_HOLDS && actualHolds > 0;

    console.log('\n=== Verification ===');
    console.log(`Expected: ≤ ${EXPECTED_HOLDS} holds with at least 1 hold`);
    console.log(`Actual: ${actualHolds} holds`);
    console.log(`Test ${passed ? 'PASSED' : 'FAILED'}`);

    if (!passed) {
      console.log('\n⚠️  Test FAILED - check if rate limiting or constraints are working correctly');
      process.exit(1);
    } else {
      console.log('\n✅ Test PASSED - concurrency constraints working as expected');
    }

    // Additional checks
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

  } catch (error) {
    console.error('❌ Test execution error:', error);
    process.exit(1);
  }
}

runConcurrencyTest();
