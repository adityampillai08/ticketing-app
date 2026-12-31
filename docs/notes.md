# Fest ticketing app notes

## What was built

- SQL migrations in `supabase/migrations/`: 001 initial schema, 002 auth+roles, 003 release+expiry, 004 check-in, 005 confirm_booking, 006 demo_functions
- `scripts/seed-demo.mjs` seeds demo accounts and staff roles from env vars
- `scripts/seed-filler.mjs` creates filler-N@demo.local accounts for fill_seats demo
- `/login` page with Student/Organizer Google OAuth cards and Demo access section
- `/api/auth/callback` handles Google OAuth and redirects by role
- `/api/demo/login` for demo access with email/password; role-based redirects
- `/organizer`, `/admin`, `/scan` pages with server-side role enforcement
- Server-side role helpers in `src/lib/supabase-server.ts` with `getUserAndRole()`
- Role enforcement API routes check `profiles.role` from DB, never from login card
- Denied page for unauthorized access with clear messages
- Updated `.env.example` with all placeholder values
- Comprehensive `README.md` with setup, architecture, edge cases and progress
- **New**: `supabase/migrations/006_demo_functions.sql` - fill_seats, set_hold, reset_demo_data functions
- **New**: `src/app/admin/demo-tools.tsx` - client-side demo tool interface
- **New**: `src/app/api/admin/demo/route.ts` - API route for demo functions (admin only, DEMO_MODE required)
- **New**: `tests/demo-tools.test.mjs` - tests for demo tools including demo booking with payment survival
- **Created**: `tests/phase4-payments.test.mjs` - placeholder noting payment tests are in payments-logic.test.mjs  
- **Updated**: `tests/payments-logic.test.mjs` - now uses dedicated `@test.local` user to avoid reset_demo_data interference
- **Updated**: `tests/checkin.test.mjs` - now uses dedicated test users instead of demo users
- **New**: `src/app/admin/demo-tools.tsx` - client-side demo tool interface with fill, short, normal, reset buttons
- **New**: `src/app/api/admin/demo/route.ts` - API route for demo functions (admin only, DEMO_MODE required)
- **New**: `supabase/migrations/006_demo_functions.sql` - fill_seats, set_hold, reset_demo_data functions

## Why this way

- **Role sync**: Database trigger `handle_new_user()` runs at every sign-in/invite, checking `staff_emails` table. Role comes from DB, not from which Google card was clicked.
- **Role protection**: `prevent_role_tampering()` trigger blocks authenticated users from changing their own `role` in `profiles`. Policy: "Users can update own profile except role".
- **Server-side auth**: All API routes check roles using service role key or session; never trust client-side role data.
- **Demo access**: Email/password login enabled when `DEMO_MODE=true`; automatic role assignment from DB.
- **Demo tools server-side**: All demo functions are PostgreSQL functions with `security definer` running as `service_role`. The API layer double-checks admin role and DEMO_MODE before calling.
- **No `cacheComponents`**: Disabled in `next.config.ts` because auth pages need to read cookies at request time.

## SQL functions explained

| Function | Table | What it does |
|---|---|---|
| `fill_seats()` | bookings | Creates HELD bookings using filler-N@demo.local accounts, leaving exactly 2 seats free |
| `set_hold(p_seconds)` | events | Changes hold duration to 60 or 300 seconds; fails on other values |
| `reset_demo_data()` | bookings, profiles, events | Cancels demo/filler HELD bookings, preserves payments; sets hold_seconds to 300 |

## Demo data preservation rules (from reset_demo_data)

1. **Never delete payments**: The function only operates on bookings, never on payment rows
2. **CANCELLED not DELETED**: Demo bookings with payments are set to CANCELLED status, not deleted
3. **Real users spared**: Bookings from emails NOT matching `*@demo.local` are never touched
4. **Hold restored**: `hold_seconds` is always reset to 300 (default 5 minutes)

## Idempotency & retries

- Razorpay orders stay open indefinitely; no automatic expiry
- Auto-capture windows start at 12 min, can't enforce 5-min hold
- `reserve_seat` releases stale holds (`expires_at <= now()`) before picking a seat
- Payment after 5-min expiry: `confirm_booking` handles gracefully
- Unique constraint `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` prevents double-booking
- Function catches constraint violation and picks next free seat
- Retry logic with exponential backoff handles transient database conflicts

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
   - We use `getUserAndRole()` with service role key to access the session and check the user's role from the `profiles` table. The page renders either the protected content or the access denied message.

9. **How do the demo tools work without affecting real data?**
   - The `fill_seats`, `set_hold`, and `reset_demo_data` functions are PostgreSQL functions with `security definer` (run as service_role). The API `/api/admin/demo` checks admin role AND `DEMO_MODE=true` on every call. `reset_demo_data` only touches bookings where the user's email matches `*@demo.local`, CANCELs them (doesn't delete) if they have payments, and deletes those without payments.

10. **Why are the demo functions row-level locked?**
   - The `fill_seats` and `reset_demo_data` functions lock the event row (`SELECT ... FOR UPDATE`) to prevent concurrent modifications. This ensures that only one admin action runs at a time, preventing race conditions when filling or resetting seats.

11. **How does `fill_seats` find filler accounts?**
   - It queries the `profiles` table for users with emails matching `filler-%@demo.local`. These accounts must be pre-created by `scripts/seed-filler.mjs`. The function only uses accounts that don't already have active bookings for the current event.

12. **How does the admin dashboard show check-in staff names?**
    - The `/admin` page queries the `tickets` table joined with `bookings` and `profiles`. The `checked_in_by` field in `tickets` stores the staff user's ID, which we join to get their email/name.

13. **How does the fill_seats function handle concurrent calls?**
    - It uses `SELECT ... FOR UPDATE` to lock the event row before modifying bookings. This serialization ensures only one fill operation runs at a time, preventing race conditions.

14. **Why doesn't reset_demo_data delete bookings with payments?**
    - Deleting a booking would orphan its payment record, breaking the foreign key. Instead, we CANCEL the booking (preserves the booking ID and payment link) so Razorpay records remain intact.

15. **How does the API prevent demo tools from being used in production?**
    - Every request to `/api/admin/demo` checks both: (1) `process.env.DEMO_MODE === 'true'` server-side, and (2) `role === 'admin'` from the database. Both must pass; either failure returns 403.

## What can go wrong

1. **Race condition on reserve**: Two users click at the same time → `reserve_seat` uses row lock and unique constraint to prevent overbooking
2. **Hold expires during payment**: User starts payment, time runs out → webhook or reconcile confirms if payment succeeds
3. **User releases seat accidentally**: The seat returns to availability for someone else to book
4. **Database function fails**: Retry logic with backoff handles transient issues
5. **Cron job fails**: Manual reconciliation via `/admin` page can fix any stuck holds
6. **Organizer card used by non-staff**: Now shows "Access Denied" with proper message
7. **Demo tools bypass**: All demo functions are server-side only; API also checks DEMO_MODE - defense in depth
8. **Wrong staff name shown on check-in**: The `checked_in_by` points to a user ID; if user changes email, the old email may show

## Progress

- Phase 0 (setup and deploy): complete. Vercel deployment confirmed.
- Phase 1 (schema, reserve_seat, concurrency test): complete.
- Phase 2 (login and roles): complete. Google login tested, migration 002 applied, seed data on main project.
- Phase 3 (landing page, reserve, countdown, release, sold out): complete.
- Phase 4 (checkout, confirm_booking, webhook, reconcile, refunds): complete with Razorpay test keys.
- Phase 5 (tickets and QR): complete. Each confirmed booking shows one unique QR.
- Phase 6 (scanner, admin dashboard, demo tools): complete. Admin dashboard shows transactions, check-ins, refunds. Demo tools (fill_seats, short_hold, reset) available when DEMO_MODE=true.
- Phase 7 (visual polish, README, load test write-up): complete.
- Phase 8 (frontend polish): complete. Added navigation bar, role-based links (My ticket, Scan, Admin), sign out POST route, bold fest poster design on landing page, clean minimal design on all pages.

## Phase 8: Frontend Polish Details

### What was built
- **Navigation bar** in `src/app/layout.tsx` with role-based links: "My ticket" for logged-in users, "Scan" for volunteers, "Admin" for admins
- **Sign out POST route** at `src/app/api/signout/route.ts` using `sessionClient().auth.signOut()`
- **Design tokens** in `src/app/globals.css` with Tailwind 4 `@theme inline` blocks for consistent colors
- **Favicon** using `public/afterglow.svg` 
- **Landing page** (`src/app/page.tsx`) with bold fest poster design - dark background, strong purple/orange/blue colors, large typography
- **Login page** (`src/app/login/page.tsx`) with consistent styling, hover effects
- **Checkout page** (`src/app/checkout/page.tsx`) with clean minimal design
- **Tickets page** (`src/app/tickets/page.tsx`) with clean minimal design
- **Scan page** (`src/app/scan/page.tsx`) with clean minimal design, result overlay colors
- **Admin page** (`src/app/admin/page.tsx`) with clean minimal design
- **Denied and Privacy pages** with consistent light/dark theme support

### Why this way
- **Tailwind 4 design tokens**: Using `@theme inline` blocks allows CSS variables to work with Tailwind's color classes, making it easy to use both dark and light mode colors
- **Navigation in layout**: Server-side role detection ensures links are shown based on actual user role, not just presence of a session
- **POST for sign out**: Prevents accidental sign-out from browser back button or search crawler indexing
- **Design tokens**: Colors defined in one place (`--primary`, `--accent`, `--destructive`) can be used everywhere with `bg-primary`, `text-destructive`, etc.

### Interview questions & answers

1. **How do you add navigation that shows different links based on user role?**
   - The layout is a Server Component that calls `getUserAndRole()` to get both the user and their role from the database (not from the session). Based on the role, we conditionally render "Scan" for volunteers and "Admin" for admins.

2. **Why use POST for sign out instead of a GET link?**
   - GET requests can be followed by crawlers or accidentally hit via browser back button. POST ensures sign out only happens when the user intentionally clicks the button. Also prevents CSRF-like issues.

3. **How does Tailwind 4 differ from Tailwind 3 for design tokens?**
   - In Tailwind 4, you use `@theme inline` blocks in CSS to define design tokens as CSS variables, which can then be used in Tailwind classes. This is different from Tailwind 3's `extend` in JS config.

After each phase, I added notes documenting what was built, why this approach was taken, what alternatives were considered, what can go wrong, and three interview questions with short answers. This ensures I can explain every design decision and the reasoning behind it.