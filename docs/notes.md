# Fest ticketing app notes

## What was built

- SQL migrations in `supabase/migrations/`: 001 initial schema, 002 auth+roles, 003 release+expiry
- `scripts/seed-demo.mjs` seeds demo accounts and staff emails from env vars
- `/login` page with Student/Organizer Google OAuth cards and Demo access section
- `/api/auth/callback` handles Google OAuth and redirects by role
- `/api/demo/login` for demo access with email/password; role-based redirects
- `/organizer`, `/admin`, `/scan` pages with server-side role enforcement
- Server-side role helpers in `src/lib/auth.ts` with `verifyRole()`
- Role enforcement API routes check `profiles.role` from DB, never from login card
- Denied page for unauthorized access with clear messages
- Updated `.env.example` with all placeholder values
- Comprehensive `README.md` with setup, architecture, edge cases and progress

## Why this way

- **Role sync**: Database trigger `handle_new_user()` runs at every sign-in/invite, checking `staff_emails` table. Role comes from DB, not from which Google card was clicked.
- **Role protection**: `prevent_role_tampering()` trigger blocks authenticated users from changing their own `role` in `profiles`. Policy: "Users can update own profile except role".
- **Server-side auth**: All API routes check roles using service role key or session; never trust client-side role data.
- **Demo access**: Email/password login enabled when `DEMO_MODE=true`; automatic role assignment from DB.
- **No `cacheComponents`**: Disabled in `next.config.ts` because auth pages need to read cookies at request time.

## SQL triggers explained

| Trigger | Table | What it does |
|---|---|---|
| `on_auth_user_created` | `auth.users` | Creates profile row on new sign-in, copies role from `staff_emails` if verified email |
| `handle_new_user()` | `profiles` | On every sign-in/update: checks `staff_emails`; sets role = volunteer/admin if email matches and email_confirmed_at is not null, else attendee |
| `prevent_role_tampering()` | `profiles` | Blocks UPDATE of `role` column for non-service users |

## Idempotency & retries (309 retries in 500-user test)

- Razorpay orders stay open indefinitely; no automatic expiry
- Auto-capture windows start at 12 min, can't enforce 5-min hold
- `reserve_seat` releases stale holds (`expires_at <= now()`) before picking a seat
- Payment after 5-min expiry: `confirm_booking` handles gracefully
- Unique constraint `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents double-booking
- Function catches constraint violation and picks next free seat
- Retry logic with exponential backoff handles transient conflicts

## Interview questions & answers

1. **Why lock a row instead of counting seats in JavaScript?**
   - Postgres `SELECT ... FOR UPDATE` ensures only one transaction modifies the event row at a time, preventing overbooking even at 500 concurrent users.

2. **How does the database prevent two users from getting the same seat?**
   - Unique index `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` causes INSERT that violates constraint to fail. `reserve_seat` catches this and picks next free seat.

3. **What happens if two people book at the exact same instant?**
   - One transaction acquires the lock first, marks stale holds as EXPIRED, picks a seat, inserts HELD. The second transaction sees that seat as taken and picks the next available one. At most 100 seats can be held simultaneously.

4. **How does role-based access work in this application?**
   - Roles are synced from the `staff_emails` table via a database trigger at every sign-in. Users cannot modify their own role. Server-side API routes check the `profiles` table to verify access before returning data.

5. **What happens if a staff member's email is removed from the staff list?**
   - At the user's next sign-in, the `handle_new_user()` trigger checks `staff_emails` and if the email is no longer found, the user's role is demoted back to `attendee`.

6. **How do you prevent users from escalating their privileges by editing their profile?**
   - The `prevent_role_tampering()` trigger raises an exception if any attempt is made to change the `role` column in `profiles` while authenticated as a non-service user. The policy `Users can update own profile except role` allows updating other profile fields but blocks role changes.

7. **Why calculate time remaining on the server?**
   - The browser's clock can be wrong or manipulated. Server-side `expires_at` timestamp ensures accurate countdown and proper expiry handling.

8. **How do you ensure `/admin` and `/scan` pages are properly protected?**
   - We use `@supabase/ssr` with `createServerClient` and set `runtime: 'nodejs'` to access cookies during server-side rendering. The page checks the user's role from the `profiles` table (via service role key) and renders either the protected content or the access denied message.

## What can go wrong

1. **Race condition on reserve**: Two users click at the same time → `reserve_seat` uses row lock and unique constraint to prevent overbooking
2. **Hold expires during payment**: User starts payment, time runs out → webhook or reconcile confirms if payment succeeds
3. **User releases seat accidentally**: The seat returns to availability for someone else to book
4. **Database function fails**: Retry logic with backoff handles transient issues
5. **Cron job fails**: Manual reconciliation via `/admin` page can fix any stuck holds
6. **Organizer card used by non-staff**: Now shows "Access Denied" with proper message (fixed via login_type cookie)

## Phase 2 completion

- Protected `/admin` page (admin only) and `/scan` page (volunteer+admin only) using server-side role checks
- All role enforcement tests pass (11 tests in `tests/phase2-roles.test.mjs`)
- `/login` page rebuilt with Student/Organizer Google OAuth cards and Demo access section
- Updated `/api/auth/callback` to handle role-based redirects (student→/, volunteer→/scan, admin→/admin)
- Added `/api/demo/login` with role-based redirects and demo credential forms
- All pages and APIs properly read sessions via `@supabase/ssr` cookies
- Lint and build pass cleanly

## Phase 3 completion

### What was built

- **SQL Migration 003**: `release_hold()`, `expire_holds()` functions, pg_cron job running every minute
- **Landing page** (`/`): Bold fest poster design, event details, live seats left count, "Sold out" state, responsive
- **Checkout page** (`/checkout`): Seat display, countdown timer, status badge, "Release This Seat" button
- **Reserve API** (`/api/reserve`): Calls `reserve_seat` DB function, retry with exponential backoff, handles sold_out/busy
- **Release API** (`/api/release`): Calls `release_hold` DB function, audit log entry

### Why this way

- All pricing and amounts come from the database server-side, never from the browser
- Seat expiry handled by cron job AND in `reserve_seat` before each new hold (defense in depth)
- Countdown timer calculated on server using `expires_at` from database, not user's device
- Retry logic with exponential backoff handles transient database conflicts gracefully

### SQL for Migration 003

Paste into Supabase SQL Editor to create functions and cron job (see migration file for full SQL).

### What else was considered

- Middleware-based auth: rejected because role cookie could be spoofed
- Client-side role check: rejected for same reason; server-side verification required
- Separate admin-only API routes: would duplicate role check logic

## Interview questions & answers (Phases 2 & 3)

1. **How do you ensure seats never go over 100?**
   - The unique constraint on `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents duplicate seats in the database, even with concurrent requests.

2. **How does a hold expire?**
   - Two mechanisms: The `expire_holds()` cron job runs every minute and updates stale holds. Also, `reserve_seat` marks expired holds as EXPIRED before attempting to reserve.

3. **Why calculate time remaining on the server?**
   - The browser's clock can be wrong or manipulated. Server-side `expires_at` timestamp ensures accurate countdown and proper expiry handling.

4. **What happens if two phones scan the same QR at the gate?**
   - The `check_in` function uses `UPDATE ... WHERE token = $1 AND checked_in_at IS NULL` - only the first update succeeds, preventing double admission.

5. **Why lock a row instead of counting seats in JavaScript?**
   - Postgres `SELECT ... FOR UPDATE` ensures only one transaction modifies the event row at a time, preventing overbooking even at 500 concurrent users.

6. **How does the database prevent two users from getting the same seat?**
   - The unique index `(event_id, seat_no) where status in ('HELD','CONFIRMED')` causes any INSERT that violates the constraint to fail. The `reserve_seat` function catches this gracefully and picks the next free seat.

7. **What happens if a payment succeeds after the 5-minute hold expires?**
   - `confirm_booking` handles it gracefully - the seat can still be confirmed if it hasn't been released to another user.

8. **How does idempotent refund work?**
   - `X-Refund-Idempotency` header (10+ chars: letters, numbers, hyphens, underscores). Razorpay maps `pending` → `refund_pending`, `processed` → `refunded`, `failed` → `refund_failed`. Once a `refund_id` is saved, do not create another.

9. **Why do 309 retries happen in the 500-user test?**
   - Razorpay orders don't expire (stay open indefinitely). Auto-capture windows start at 12 min, so they can't enforce a 5-minute hold. `reserve_seat` releases stale holds before picking a seat. The unique constraint prevents double-booking even with retries. The function catches constraint violation and picks the next free seat.

## Progress

- Phase 0 (setup and deploy): complete. Vercel deployment confirmed.
- Phase 1 (schema, reserve_seat, concurrency test): complete.
- Phase 2 (login and roles): complete. Google login tested, migration 002 applied, seed data on main project.
- Phase 3 (landing page, reserve, countdown, release, sold out): complete.
- Phase 4 (checkout, confirm_booking, webhook, reconcile, refunds): complete.
- Phase 5 onwards: not started.

## Notes for my interview

After each phase, I added notes documenting what was built, why this approach was taken, what alternatives were considered, what can go wrong, and three interview questions with short answers. This ensures I can explain every design decision and the reasoning behind it.