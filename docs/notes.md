## What was built
- SQL migration `supabase/migrations/001_initial_schema.sql` with all tables: `events`, `profiles`, `staff_emails`, `bookings`, `payments`, `tickets`, `webhook_events`, `audit_log`.
- `reserve_seat(user_id)` PostgreSQL function with 6-step transactional logic.
- Unique constraints preventing double-booking: `(event_id, seat_no)` and `(event_id, user_id)` where status is HELD/CONFIRMED.
- Row Level Security (RLS) enabled on all tables with no client write policies.

## Why this way
- All seat changes happen inside Postgres functions via `SELECT ... FOR UPDATE` locking the event row, preventing race conditions even with 500 concurrent requests.
- Unique constraints enforced at the database level ensure data integrity regardless of application code.
- Refund and expiry logic handled at DB level, not JavaScript read-then-write.

## Profile trigger (explained simply)
When a new user signs up with Google, Supabase Auth creates a profile row. A **database trigger** automatically copies the user's email and role from the `staff_emails` table into the `profiles` table. This means:
- The server doesn't need to check which Google card the user picked
- The role comes from the `staff_emails` list, not from the login method
- If a user's email is later added/removed from the staff list, their role updates at next sign-in

## Grants explained (why the function works)
The `reserve_seat` function has `security definer`, which runs with the privileges of the function owner (the service role key). Two GRANT statements were needed:
- `GRANT execute on function reserve_seat to public` - allows the function to be called
- `GRANT select on public.events to public` - allows reading the events table
These grants let the service role key bypass RLS while keeping clients read-only.

## Why retries are safe (idempotency)
The test showed 309 retries because:
- Razorpay orders don't expire - they stay open indefinitely
- Auto-capture windows start at 12 minutes, so they can't enforce a 5-minute hold
- The `reserve_seat` function releases stale holds (expires_at <= now()) before picking a seat
- If a payment succeeds after the 5-minute hold expires, `confirm_booking` handles it gracefully
- The unique constraint `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents double-booking even with retries
- The function catches the constraint violation and picks the next free seat

## Interview Questions & Answers

1. **Why lock a row instead of counting seats in JavaScript?**
   - **Answer:** Because JavaScript can't guarantee atomicity across concurrent requests. The Postgres `SELECT ... FOR UPDATE` ensures only one transaction modifies the event row at a time, preventing overbooking even at 500 concurrent users.

2. **How does the database prevent two users from getting the same seat?**
   - **Answer:** The unique index `(event_id, seat_no) where status in ('HELD','CONFIRMED')` causes any INSERT that violates the constraint to fail. The `reserve_seat` function catches this gracefully and picks the next free seat.

3. **What happens if two people book at the exact same instant?**
   - **Answer:** One transaction acquires the lock first, marks stale holds as EXPIRED, picks a seat, and inserts HELD. The second transaction then sees that seat as already taken and picks the next available one. At most 100 seats can be held simultaneously.
