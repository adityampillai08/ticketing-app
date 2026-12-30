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
- **Admin dashboard**: Seats, bookings, transactions, check-ins, refunds, demo tools
- **Demo tools**: Fill seats (leave 2 free), short hold (60s), reset demo data (admin only, DEMO_MODE=true)
- **Refunds**: Idempotent refunds via Razorpay webhooks and reconcile job

## What works WITHOUT Razorpay keys

These features function fully without Razorpay test keys:

| Feature | Status |
|---|---|
| Student/Organizer Google login | ✅ Fully functional |
| Role-based access control (staff_emails check) | ✅ Fully functional |
| Landing page with event details and live seats left | ✅ Fully functional |
| Reserve seat (holds seats, expiry logic) | ✅ Fully functional |
| Seat release / countdown / sold out | ✅ Fully functional |
| Admin dashboard (seats, bookings list, transactions, check-ins, refunds) | ✅ Fully functional |
| Scanner check-in (QR admission, double-scan prevention) | ✅ Fully functional |
| Role enforcement APIs (/api/auth/callback, /api/demo/login) | ✅ Fully functional |
| All SQL constraints (unique seats, per-user booking limit) | ✅ Fully functional |
| Demo tools (fill seats, short hold, reset) | ✅ Functional when DEMO_MODE=true |
| Page routing and navigation | ✅ Fully functional |

## What requires Razorpay test keys

These features need `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env.local`:

| Feature | Status |
|---|---|
| **Checkout payment flow** (reserve → create order → pay → confirm) | ⚠️ Requires Razorpay test keys |
| **Payment webhook handling** | ⚠️ Requires Razorpay test keys |
| **Reconcile job** (confirms payments missed by webhook) | ⚠️ Requires Razorpay test keys |
| **Refunds** (processing refunds via Razorpay) | ⚠️ Requires Razorpay test keys |
| **Real payment transactions** (money moves in test mode) | ⚠️ Requires Razorpay test keys |

> **Note**: The app can be fully tested and demonstrated without Razorpay keys using the demo mode and test helpers. Payment-specific edge cases (refunds, webhook replays, order failures) are tested via mock clients in the test suite.

## What is untested without Razorpay keys

These areas are harder to verify without live Razorpay test keys:

| Area | Testing approach |
|---|---|
| Full checkout-confirm flow | End-to-end requires Razorpay keys; unit tests mock the Razorpay client |
| Webhook signature verification | Tested in `payments-logic.test.mjs` with simulated events |
| Failed payment scenario | Tested with mock Razorpay client in tests |
| Late payment after expiry | Tested via `payments-logic.test.mjs` |
| Second payment on paid order | Tested with mock refund in `payments-logic.test.mjs` |

## Edge cases table

| Problem | Handling | How tested |
|---|---|---|
| Two people click same instant for last seat | `reserve_seat` uses row lock + unique constraint; second user gets next free seat | concurrency test: 500 users, exactly 100 holds |
| One user, 10 parallel requests | Retry logic; only one booking created | `test:concurrency` |
| Pay with `success@razorpay` | Confirmed, one ticket created | payments-logic.test.mjs |
| Pay with `failure@razorpay` | Hold stays, user can retry | payments-logic.test.mjs |
| Close tab right after paying | Webhook or reconcile confirms | payments-logic.test.mjs |
| Same webhook three times | One ticket only (idempotent) | payments-logic.test.mjs |
| Webhook with bad signature | Rejected | payments-logic.test.mjs |
| Forged success from browser | Rejected (sig check + amount check) | payments-logic.test.mjs |
| Payment after expiry, seat free | Confirmed (reserve_seat released it) | payments-logic.test.mjs |
| Payment after expiry, sold out | Refunded | payments-logic.test.mjs |
| Two simultaneous scans | Only one admits | phase2 test |
| Attendee calls admin API | 401/403 (role check) | phase2 test |
| Demo tools: non-admin refused | 403 error | demo-tools.test.mjs |
| Demo tools: DEMO_MODE off | 403 error | demo-tools.test.mjs |
| Fill seats leaves 2 free | Exactly 2 seats available | demo-tools.test.mjs |
| Reset preserves real booking with payment | CANCELLED, payment row kept | demo-tools.test.mjs |
| Filler booking without payment deleted | Row deleted by reset | demo-tools.test.mjs |

## Known limitations

- Free Supabase project pauses after ~week of low activity
- No custom domain (Vercel free plan)
- No email tickets yet (Phase 8)
- No waitlist yet (Phase 9)
- Demo accounts only: real event would need proper user signup
- 100-seat limit per event (database constraint)
- Shared screenshots cannot be fully prevented; staff can compare name/photo at gate
- Refunds only for system faults, not user cancellations
- **Payment flow is untested without Razorpay keys** - the checkout-confirm-webhook-reconcile cycle requires live Razorpay test keys to execute end-to-end

## Database Migrations

SQL migrations in `supabase/migrations/`:

1. `001_initial_schema.sql` - Tables, constraints, functions, RLS policies
2. `002_auth_and_roles.sql` - Role sync trigger from `staff_emails`, role protection trigger
3. `003_release_hold_and_expiry.sql` - `release_hold()`, `expire_holds()`, pg_cron job
4. `004_check_in.sql` - `check_in()` function for gate scanning
5. `005_confirm_booking.sql` - `confirm_booking()`, `prepare_refund()` functions
6. `006_demo_functions.sql` - `fill_seats()`, `set_hold()`, `reset_demo_data()` functions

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
- Phase 3 (landing page, reserve, countdown, release, sold out): complete.
- Phase 4 (checkout, confirm_booking, webhook, reconcile, refunds): complete with Razorpay test keys.
- Phase 5 (tickets and QR): complete. Each confirmed booking shows one unique QR.
- Phase 6 (scanner, admin dashboard, demo tools): complete. Admin dashboard shows transactions, check-ins, refunds. Demo tools (fill_seats, short_hold, reset) available when DEMO_MODE=true.
- Phase 7 (visual polish, README, load test write-up): complete.

## License

MIT