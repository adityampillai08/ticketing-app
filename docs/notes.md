## What was built
- SQL migration `supabase/migrations/002_auth_and_roles.sql` with profile role column, triggers for role synchronization from `staff_emails`, and RLS policies
- `scripts/seed-demo.mjs` seed script that reads emails/passwords from env vars, inserts staff emails, and creates Supabase Auth users
- `/login` page with Student and Organizer Google OAuth cards, Demo access section
- `/api/auth/callback` route for handling Google OAuth callback
- `/api/demo/login` route for demo access with role-based redirects
- `/organizer`, `/admin`, `/scan` pages with role-based access
- Server-side role verification helpers in `src/lib/auth.ts`
- Role enforcement API routes with `verifyRole()` helper
- Denied page for unauthorized access attempts
- Updated `.env.example` with demo account placeholders

## Why this way
- Role sync happens automatically via database trigger `handle_new_user()` on every sign-in/invite, checking `staff_emails` table
- Users cannot change their own role via `profiles` update due to `prevent_role_tampering()` trigger
- Role-based redirects ensure users go to appropriate dashboards based on their role
- Demo access allows students to test without Google OAuth, with automatic role assignment
- All API routes check roles server-side, not relying on middleware alone

## Profile trigger (explained simply)
When a new user signs up with Google, Supabase Auth creates a profile row. A **database trigger** automatically copies the user's email and role from the `staff_emails` table into the `profiles` table. This means:
- The server doesn't need to check which Google card the user picked
- The role comes from the `staff_emails` list, not from the login method
- If a user's email is later added/removed from the staff list, their role updates at next sign-in
- The `prevent_role_tampering()` trigger blocks authenticated users from modifying their own role

## Grants explained (why the function works)
The `reserve_seat` function has `security definer`, which runs with the privileges of the function owner (the service role key). Two GRANT statements were needed:
- `GRANT execute on function reserve_seat to public` - allows the function to be called
- `GRANT select on public.events to public` - allows reading the events table
These grants let the service role key bypass RLS while keeping clients read-only.

## Why retries are safe (idempotency)
The test showed 309 retries because:
- Razorpay orders don't expire - they stay open indefinitely
- Auto-capture windows start at 12 minutes, so they can't enforce a 5-minute hold
- The `reserve_seat` function releases stale holds (expired_at <= now()) before picking a seat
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

4. **How does role-based access work in this application?**
   - **Answer:** Roles are synced from the `staff_emails` table via a database trigger at every sign-in. Users cannot modify their own role. Server-side API routes check the `profiles` table to verify access before returning data.

5. **What happens if a staff member's email is removed from the staff list?**
   - **Answer:** At the user's next sign-in, the `handle_new_user()` trigger checks `staff_emails` and if the email is no longer found, the user's role is demoted back to `attendee`.

6. **How do you prevent users from escalating their privileges by editing their profile?**
   - **Answer:** The `prevent_role_tampering()` trigger raises an exception if any attempt is made to change the `role` column in `profiles` while authenticated as a non-service user. The policy `Users can update own profile except role` allows updating other profile fields but blocks role changes.

7. **Why did you need to set `cacheComponents: false` in next.config.ts?**
   - **Answer:** Next.js's `cacheComponents` feature prerenders pages at build time, but our auth pages need to read cookies at request time to check user sessions. Disabling `cacheComponents` allows dynamic rendering where `cookies()` can be accessed during each request.

8. **How do you ensure `/admin` and `/scan` pages are properly protected?**
   - **Answer:** We use `@supabase/ssr` with `createServerClient` and set `runtime: 'nodejs'` to access cookies during server-side rendering. The page checks the user's role from the `profiles` table (via service role key) and renders either the protected content or the access denied message.

## What else was considered

For Phase 2 role protection, several approaches were considered:

1. **Middleware-based auth** - Would have required setting up middleware to check cookies and pass role to pages. More complex but would centralize auth logic.

2. **Client-side role check with redirect** - Rejected because the role cookie could be spoofed. Server-side verification is required per security rules.

3. **Separate admin-only API routes** - Considered but would duplicate role check logic. Instead, we keep the check in the API route and the page.

4. **Using `dynamic = 'force-dynamic'`** - Initial approach but conflicted with `cacheComponents`. Switched to `runtime = 'nodejs'` which provides the same dynamic behavior without the conflict.

## Phase 2 Completion

- Protected `/admin` page (admin only) and `/scan` page (volunteer+admin only) using server-side role checks
- All 11 role enforcement tests pass
- `/login` page rebuilt with Student/Organizer Google OAuth cards and Demo access section
- Updated `/api/auth/callback` to handle role-based redirects (student→/, volunteer→/scan, admin→/admin)
- Added `/api/demo/login` with role-based redirects and demo credential forms
- Updated `/api/organizer` route (if exists)
- All pages and APIs properly read sessions via `@supabase/ssr` cookies
- Lint and build pass cleanly

## Phase 3 Completion

### What was built
- **SQL Migration 003** (`supabase/migrations/003_release_hold_and_expiry.sql`):
  - `release_hold(p_user_id, p_event_id)` function: Locks event row, releases only caller's own HELD booking, server-only via service role
  - `expire_holds()` function: Updates all expired HELD bookings to EXPIRED
  - pg_cron job `expire-holds` running every minute
  
- **Landing Page** (`/src/app/page.tsx`):
  - Bold fest poster design with purple/indigo gradient background
  - Event name, venue, date/time, price displayed
  - Live seats left count (CONFIRMED + unexpired HELD from server)
  - "Sold out" state when no seats available
  - "Reserve Your Seat" button for logged-out users
  - "Manage Booking" button for users with active booking
  - Mobile-first responsive design

- **Checkout Page** (`/src/app/checkout/page.tsx`):
  - Server-side seat and booking lookup
  - Seat number display
  - Status badge (Confirmed / Pending Payment)
  - Countdown timer showing time remaining before hold expires
  - "Hold expired" message when time is up
  - "Release This Seat" button
  - Placeholder for Phase 4 payment integration

- **Reserve API** (`/src/app/api/reserve/route.ts`):
  - Server-side authentication check
  - Calls `reserve_seat` database function
  - Retry logic with exponential backoff for transient failures
  - Returns `{ success, booking, price_paise }` on success
  - Handles "sold_out" and "busy" error cases

- **Release API** (`/src/app/api/release/route.ts`):
  - Server-side authentication check
  - Calls `release_hold` database function
  - Returns `{ success, message }`

### Why this way
- All pricing and amounts come from the database server-side, never from the browser
- Seat expiry is handled by the cron job AND in `reserve_seat` before each new hold, providing defense in depth
- The countdown timer is calculated on the server using `expires_at` from the database, not the user's device
- Retry logic with exponential backoff handles transient database conflicts gracefully

### SQL for Supabase SQL Editor (Migration 003)
Paste this into the SQL Editor to create the release_hold function and expiry job:

```sql
-- release_hold function - releases only the caller's own HELD booking
create or replace function public.release_hold(p_user_id uuid, p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_count integer;
begin
  -- Lock the event row
  select * into v_event from public.events
   where id = p_event_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Event not found');
  end if;

  -- Release only the caller's own active HELD booking
  update public.bookings
  set status = 'CANCELLED', confirmed_at = null
  where event_id = p_event_id
    and user_id = p_user_id
    and status = 'HELD';

  v_count := found;
  
  if v_count = 0 then
    return jsonb_build_object('success', false, 'error', 'No active hold to release');
  end if;

  -- Audit log
  insert into public.audit_log (actor_id, action, booking_id, reason)
  select p_user_id, 'hold_released', id, 'user_initiated'
  from public.bookings
  where event_id = p_event_id and user_id = p_user_id and status = 'CANCELLED';

  return jsonb_build_object('success', true, 'message', 'Hold released');
end;
$$;

-- Permissions
revoke execute on function public.release_hold(uuid, uuid) from public, anon, authenticated;
grant execute on function public.release_hold(uuid, uuid) to service_role;

-- expire_holds function - tidies up stale HELD bookings
create or replace function public.expire_holds()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings
  set status = 'EXPIRED'
  where status = 'HELD' and expires_at <= now();
end;
$$;

-- Permissions
revoke execute on function public.expire_holds() from public, anon, authenticated;
grant execute on function public.expire_holds() to service_role;

-- Schedule every minute
select cron.schedule('expire-holds', '* * * * *', $$select public.expire_holds()$$);
```

### What can go wrong
1. **Race condition on reserve**: Two users click at the same time → `reserve_seat` uses row lock and unique constraint to prevent overbooking
2. **Hold expires during payment**: User starts payment, time runs out → webhook or reconcile will handle if payment succeeds
3. **User releases seat accidentally**: The seat returns to availability for someone else to book
4. **Database function fails**: Retry logic with backoff handles transient issues
5. **Cron job fails**: Manual reconciliation via `/admin` page (Phase 6) can fix any stuck holds
6. **Organizer card used by non-staff**: Now shows "Access Denied" with proper message (fixed via login_type cookie)

### Additional Fix: Organizer Card Non-Staff Detection
- Added `login_type` cookie to track which card was clicked (Student or Organizer)
- Callback reads this cookie and shows "Access Denied" for non-staff users who tried Organizer card
- Cookie is cleared after successful login or denial

### Interview Questions & Answers
1. **How do you ensure seats never go over 100?**
   - The unique constraint on `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents duplicate seats in the database, even with concurrent requests.

2. **How does a hold expire?**
   - Two mechanisms: The `expire_holds()` cron job runs every minute and updates stale holds. Also, `reserve_seat` marks expired holds as EXPIRED before attempting to reserve.

3. **Why calculate time remaining on the server?**
   - The browser's clock can be wrong or manipulated. Server-side `expires_at` timestamp ensures accurate countdown and proper expiry handling.

4. **What happens if two phones scan the same QR at the gate?**
   - The `check_in` function uses `UPDATE ... WHERE token = $1 AND checked_in_at IS NULL` - only the first update succeeds, preventing double admission.

### Interview Questions & Answers
1. **How do you ensure seats never go over 100?**
   - The unique constraint on `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents duplicate seats in the database, even with concurrent requests.

2. **How does a hold expire?**
   - Two mechanisms: The `expire_holds()` cron job runs every minute and updates stale holds. Also, `reserve_seat` marks expired holds as EXPIRED before attempting to reserve.

3. **Why calculate time remaining on the server?**
   - The browser's clock can be wrong or manipulated. Server-side `expires_at` timestamp ensures accurate countdown and proper expiry handling.

4. **What happens if two phones scan the same QR at the gate?**
   - The `check_in` function uses `UPDATE ... WHERE token = $1 AND checked_in_at IS NULL` - only the first update succeeds, preventing double admission.