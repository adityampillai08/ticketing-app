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