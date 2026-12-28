# Fest ticketing app

Ticket booking and gate check-in for one college fest event: 100 seats, ₹199, 5-minute hold, Razorpay Test Mode.

**Live**: [https://ticketing-app-xxx.vercel.app](https://ticketing-app-xxx.vercel.app)

**Student demo login**: Google "student@demo.local" or use the "Continue with Google: Student" card on `/login`.

## What it does

A website for booking and checking in to a college fest event with 100 seats at ₹199 each. Features:

- **Mobile-first**: Phone screens designed first, desktop checked too
- **Seat management**: 100 seats, never sells more than available
- **5-minute hold**: Seats held for 5 minutes then released
- **Google login**: Students and organizers both use Google; role determined from `staff_emails` DB table, not which card was clicked
- **Role-based access**: Students → `/`, Volunteers → `/scan`, Admins → `/admin`
- **Digital tickets**: QR codes for gate check-in
- **Admin dashboard**: Seats, revenue, check-ins, bookings, reconcile
- **Refunds**: Idempotent refunds via Razorpay webhooks and reconcile job

**Key promises kept**:

1. Never sell more than 100 seats (unique DB constraint)
2. Never keep money without giving a seat (refund on failure)
3. Never admit one ticket twice (single-use QR codes)

## Setup

1. Clone the repo
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env.local` and fill in values
4. Set up Supabase project and OAuth
5. Run migrations: `supabase db reset` or apply SQL files in `supabase/migrations/`
6. Seed demo accounts: `node scripts/seed-demo.mjs`
7. Run dev server: `npm run dev`

### Environment variables

Copy `.env.example` and fill values (never commit real secrets):

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anonymous key for client |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-side only) |
| `RAZORPAY_KEY_ID` | Razorpay test key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay test key secret (server-side only) |
| `WEBHOOK_SECRET` | Webhook signature secret (server-side only) |
| `DEMO_MODE=true` | Enable demo login with email/password |
| `DEMO_STUDENT_EMAIL` | e.g. student@demo.local |
| `DEMO_STUDENT_PASS` | Demo student password |
| `DEMO_VOLUNTEER_EMAIL` | e.g. volunteer@demo.local |
| `DEMO_VOLUNTEER_PASS` | Demo volunteer password |
| `DEMO_ADMIN_EMAIL` | e.g. admin@demo.local |
| `DEMO_ADMIN_PASS` | Demo admin password |
| `GMAIL_USER` | For email feature (Phase 8) |
| `GMAIL_APP_PASSWORD` | For email feature (Phase 8) |

### Database migrations

SQL migrations in `supabase/migrations/` applied in order:

1. `001_initial_schema.sql` - Tables, constraints, functions, RLS policies
2. `002_auth_and_roles.sql` - Role sync trigger from `staff_emails`, role protection trigger
3. `003_release_hold_and_expiry.sql` - `release_hold()`, `expire_holds()`, pg_cron job

Run migrations with Supabase CLI: `supabase db push` or apply SQL manually.

### Google OAuth setup

1. Create OAuth client in Google Cloud Console
2. Authorized redirect: `http://localhost:3000/api/auth/callback`
3. In Supabase, add Google provider with the same client ID/secret
4. Publish the OAuth consent screen or add test users

## Architecture

### Booking states

```
HELD --(5 min expire)--> EXPIRED
HELD --(payment captured)--> CONFIRMED --(ticket generated)--> TICKET
CONFIRMED --(late payment)--> CONFIRMED (reconcile job handles this)
CANCELLED --(user released)--> seat freed
```

### Key constraints

- Unique `(event_id, seat_no) WHERE status IN ('HELD','CONFIRMED')` - prevents double-booking
- Unique `(event_id, user_id) WHERE status IN ('HELD','CONFIRMED')` - one booking per user
- `reserve_seat` function uses `SELECT ... FOR UPDATE` to lock event row per transaction

### Roles (from `staff_emails` table)

| Email on staff list | Role |
|---|---|
| Added as `volunteer` | volunteer |
| Added as `admin` | admin |
| Not on list | attendee |

Role is synced from DB at every sign-in via `handle_new_user()` trigger. Users cannot modify their own role.

## Decisions (with rejections)

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| State management | Postgres transactions + row locks | Redis cache | 100 seats, one DB suffices; extra service = another failure point |
| Price source | Database (service role key) | Browser/JS | Never trust browser for money; amount from DB only |
| Login | Google for all, role from DB | Separate login cards with role check | Role comes from `profiles.role` from `staff_emails`, not which card clicked |
| Payment | Razorpay Standard, test mode | Stripe, PayU | Task requires Razorpay; test mode only, no custom domain |
| Hosting | Vercel free plan | Netlify, Railway | Vercel free plan works; webhooks need HTTPS |
| Seat expiry | DB `expires_at` + cron job | JavaScript timer only | Browser clock can be wrong; server `expires_at` is source of truth |
| One ticket per account | DB constraint + function logic | Email verification per account | Someone with two Google accounts can get two tickets — documented in README |
| Refunds | Only system faults, no user cancellations | Full user refunds | Business rule: no user cancellations of paid tickets |

## Edge cases table

| Problem | Handling | How tested |
|---|---|---|
| Two people click same instant for last seat | `reserve_seat` uses row lock + unique constraint; second user gets next free seat | concurrency test: 500 users, exactly 100 holds |
| One user, 10 parallel requests | Retry logic; only one booking created | `test:concurrency` |
| Pay with `success@razorpay` | Confirmed, one ticket created | phase3 test |
| Pay with `failure@razorpay` | Hold stays, user can retry | phase3 test |
| Close tab right after paying | Webhook or reconcile confirms | phase3 test |
| Same webhook three times | One ticket only (idempotent) | phase3 test |
| Webhook with bad signature | Rejected | phase3 test |
| Forged success from browser | Rejected (sig check + amount check) | phase3 test |
| Payment after expiry, seat free | Confirmed (reserve_seat released it) | phase3 test |
| Payment after expiry, sold out | Refunded | phase3 test |
| Second payment on paid order | Refunded | phase3 test |
| Two simultaneous scans | Only one admits | phase2 test |
| Attendee calls admin API | 401/403 (role check) | phase2 test |

## Load test result

```
npm run test:concurrency
```

500 users race for 100 seats:

- **Successful holds**: 100 (exactly seat capacity)
- **Sold out replies**: 400 (remaining users)
- **Seat numbers**: exactly 1 to 100, none repeated
- **Different users**: every seat has a different user
- **Requests retried**: ~309 (transient conflicts resolved via retry + unique constraint handling)

Known limitation: traffic spikes near seat capacity may see retries; exponential backoff handles this.

## Known limitations

- Free Supabase project pauses after ~week of low activity
- No custom domain (Vercel free plan)
- No email tickets yet (Phase 8)
- No waitlist yet (Phase 9)
- Demo accounts only: real event would need proper user signup
- 100-seat limit per event (database constraint)
- Shared screenshots cannot be fully prevented; staff can compare name/photo at gate
- Refunds only for system faults, not user cancellations

## Accounts to create (for submission)

| When | Account |
|---|---|
| Phase 0 | GitHub, Vercel, Supabase |
| Phase 2 | Google Cloud (OAuth client) |
| Phase 4 | Razorpay (test keys and webhook) |
| Phase 8 | New Gmail with 2-step verification + app password |

## Progress

- Phase 0 (setup and deploy): complete. Vercel deployment confirmed.
- Phase 1 (schema, reserve_seat, concurrency test): complete.
- Phase 2 (login and roles): complete. Google login tested, migration 002 applied, seed data on main project.
- Phase 3 (landing page, reserve, countdown, released, sold out): complete.
- Phase 4 onwards: not started.

## License

MIT