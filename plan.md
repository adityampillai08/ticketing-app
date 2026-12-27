# Fest ticketing app: build plan

CSI selection task. Solo build with Claude Code. Demo and interview after submission.

## The goal

A website (mobile friendly, no installed app). One event, 100 seats, ₹199 a ticket, 5 minutes to pay after reserving. Three promises the app has to keep:

1. Never sell more than 100 seats.
2. Never keep money without giving a seat. If no seat can be given, refund it.
3. Never admit one ticket twice, and always give staff a way to help a genuine attendee.

Every design choice below serves one of these.

## Stack and why

| Part | Choice | Reason to give in the interview |
|---|---|---|
| App | Next.js (App Router) with TypeScript | Pages and server code live in one repo and deploy together |
| Styling | Tailwind CSS | Quick to make two distinct looks |
| Database | Supabase Postgres | Transactions, row locks and unique constraints, which booking needs |
| Login | Supabase Auth with Google for everyone; email and password only for demo accounts | One tap, no passwords to manage for real users |
| Payments | Razorpay Standard Checkout, Test Mode | Required by the task; card details never touch our server |
| Hosting | Vercel free plan | Free HTTPS address, which webhooks and phone cameras need |
| Scheduled jobs | Supabase pg_cron and pg_net | Vercel's free cron only runs once a day |
| Email (extra) | Nodemailer with a new Gmail account and app password | Resend needs a domain to email other people |
| QR | `qrcode` to draw, `@yudiel/react-qr-scanner` to scan | Check both are still maintained before installing |

Not using Redis, Kafka or microservices. For 100 seats, one Postgres database handles the contention, and each extra service is another thing that can fail.

## Decisions made

- One ticket per account. Limitation to admit in the README: someone with two Google accounts can get two.
- Anyone with a Google account can sign up. The task does not limit it to college students.
- Sold out first. Waitlist and email come after the core is submitted-quality.
- Refunds only for system faults. No user cancellations of paid tickets.
- Users can release their own unpaid hold.
- Ticket shown in the app. Email is an extra.
- Event name "Afterglow '27" is a made-up placeholder, kept in one config place.

## Login and roles

`/login` shows two large cards, laid out like the E-Khata login page (https://ekhata-gamma.vercel.app/login):

- **Student**: "Continue with Google".
- **Organizer**: "Continue with Google". Only emails on the staff list get in.

Under the cards, a small "Demo access" section:

- A one-click "Try as demo student" button.
- An email and password form for the demo volunteer and demo admin. Their passwords go in the private submission and are never shown on the site.

Rules:

- The card a person picks never decides their role. The server reads the role from the database. An email that is not on the staff list sees "not an organizer account" and stays a student.
- `staff_emails` (email, role) is the staff list. Only server code can edit it. A matching, verified email gets that role at sign-in.
- Demo accounts are made by a seed script with the email already confirmed, with passwords read from environment variables. The one-click button signs in on the server, so no password reaches the browser.
- There is no signup form. If someone creates an email account through Supabase's API, keep email confirmation on; they start as `attendee`.
- Publish the Google OAuth consent screen, or only listed test users can log in.
- Roles: `attendee` (students) books; `volunteer` scans and looks people up; `admin` also sees money, refunds and check-in undo.
- After login: students go to `/`, volunteers to `/scan`, admins to `/admin`.

## Demo tools

A panel on `/admin`, only for admins and only when `DEMO_MODE=true`:

- **Fill seats**: leaves a chosen number free (for example 2), to show the last-seat and sold-out cases.
- **Short hold**: switch the hold from 5 minutes to 60 seconds, to show a seat being released. The default stays 5 minutes, as the task asks.
- **Reset demo data**: clear bookings, payments and tickets. Razorpay test records stay in Razorpay.

Each action is written to the audit log. The README says what these do and that a real event would turn them off.

## Demo script

1. Reset, then fill all but 2 seats.
2. Book one seat as demo student and pay with `success@razorpay`. Show the QR.
3. On a second browser, hold the last seat and let it expire with short hold on.
4. Scan the QR as demo volunteer, then scan it again to show "already used".
5. Show the admin dashboard: the payment, the check-in and the audit log.

## Data model

All times are `timestamptz` and come from the database clock, never the user's device. Money is stored in paise (19900).

- `events`: id, name, venue, starts_at, capacity (100), price_paise, hold_seconds (300)
- `profiles`: id (auth user id), email, full_name, avatar_url
- `bookings`: id, event_id, user_id, seat_no, status, expires_at, razorpay_order_id (unique), created_at, confirmed_at
- `payments`: razorpay_payment_id (unique), razorpay_order_id, booking_id, amount_paise, status (`captured`, `refund_pending`, `refunded`, `refund_failed`), refund_id
- `tickets`: id, booking_id (unique), token (unique, 128 bits of randomness), checked_in_at, checked_in_by
- `webhook_events`: event_id (from `x-razorpay-event-id`, unique), type, payload, processed_at
- `staff_emails`: email (unique, lowercase), role (`volunteer` or `admin`)
- `audit_log`: actor_id, action, booking_id, reason, created_at

Booking statuses: `HELD`, `CONFIRMED`, `EXPIRED`, `CANCELLED`.

```
HELD -> CONFIRMED   payment captured and checked
HELD -> EXPIRED     5 minutes passed
HELD -> CANCELLED   user released it
EXPIRED/CANCELLED -> CONFIRMED   late payment and a seat is still free
```

Refund state lives on the payment, because a confirmed booking can receive a second payment that needs refunding.

Constraints that hold even if the code has a bug:

- `seat_no` checked between 1 and capacity
- unique `(event_id, seat_no)` where status is `HELD` or `CONFIRMED`
- unique `(event_id, user_id)` where status is `HELD` or `CONFIRMED`

## The three database functions

These are the heart of the project. Each runs as one transaction and starts by locking the event row (`SELECT ... FOR UPDATE`), so changes to seats happen one at a time.

### reserve_seat(user_id)

1. Lock the event.
2. Mark holds past `expires_at` as `EXPIRED`.
3. If the user already has an active booking, return it (handles double clicks and many tabs).
4. If the user has made 5 holds in the last hour, refuse.
5. Pick the lowest free seat number. If none, return "sold out".
6. Insert `HELD` with `expires_at = now() + hold_seconds`.

### confirm_booking(order_id, payment_id, amount)

1. Lock the event, then find the booking by order id.
2. If this payment id is already recorded, return the earlier result.
3. If the amount is wrong, record the payment as `refund_pending`.
4. If the booking is `CONFIRMED` by another payment, record this one as `refund_pending`.
5. If the booking is `HELD`, confirm it and create the ticket. This applies even a few seconds past expiry, as long as the seat has not been released.
6. If it was released: confirm if the user has no other confirmed ticket and a seat is free (reusing their newer unpaid hold if they have one). Otherwise `refund_pending`.

### check_in(token, staff_id)

A single `UPDATE ... WHERE token = $1 AND checked_in_at IS NULL`. If two phones scan at once, only one update succeeds. Otherwise report "already used" with time and staff name, or "not a valid ticket".

### Security rule for all three

Supabase lets browsers call database functions by default. Revoke execute from `public`, `anon` and `authenticated`, and call these only from server code with the service role key. Turn on row level security on every table, with no client write policies.

## Payment flow

1. User presses reserve. Server calls `reserve_seat`.
2. Server creates a Razorpay order: amount from the database, currency `INR`, `receipt` = booking id (40 characters at most, unique), booking id in `notes`, auto-capture on. Save the order id. Retries after a failed payment reuse this order. If Razorpay rejects the receipt as a duplicate (the order was created but never saved), ask the user to release the seat and reserve again.
3. Browser opens Checkout with a timeout equal to the seconds left.
4. On success, browser sends order id, payment id and signature to the server.
5. Server checks the HMAC-SHA256 signature of `order_id|payment_id` using the order id from our database and a timing-safe comparison, then asks Razorpay's API that the payment is `captured`, with the right order and amount.
6. Server calls `confirm_booking`.

Two backups for when step 4 never happens:

- Webhook (`order.paid`, `payment.captured`, `payment.authorized`, `payment.failed`, `refund.processed`, `refund.failed`). Verify the signature against the raw request body. Save the event id; skip only events already marked processed. Set `processed_at` after the work succeeds, so a crash gets retried. Reply within 5 seconds.
- Reconcile job every 2 minutes (and an admin "reconcile now" button). For every booking with an order from the last 3 days, ask Razorpay for that order's payments and pass each captured one to `confirm_booking`, which also catches a second payment. It also sends pending refunds. pg_cron calls this endpoint with a secret header, and requests without it are refused.

Refunds:

- Send `X-Refund-Idempotency` (10 characters or more: letters, numbers, hyphens, underscores). Make it once per payment, store it, and reuse it with the same request body.
- A 409 means the earlier request is still running or the body changed. Wait and check; never switch to a new key just to push it through.
- Razorpay `pending` maps to our `refund_pending`, `processed` to `refunded`, `failed` to `refund_failed`. Once a `refund_id` is saved, do not create another.
- A failed refund is not retried automatically. It shows on the admin dashboard.

A payment that is only `authorized` does not get a ticket. The UI says "payment processing" and waits.

## Razorpay API notes

Base address `https://api.razorpay.com/v1`, with HTTP basic auth (key id and secret) from server code only.

| Call | Used for |
|---|---|
| `POST /orders` | Create the order |
| `GET /orders/:id/payments` | Reconcile, and check before retrying anything |
| `GET /payments/:id` | Confirm status, amount and order |
| `POST /payments/:id/refund` | Refund |

- An order stays open after our 5 minutes: Razorpay orders do not expire. The Checkout `timeout` only closes the window, so late payments must still be handled.
- Auto-capture windows start at 12 minutes, so they cannot enforce a 5-minute hold either.
- Order states go `created`, `attempted`, `paid`. Never move a booking backwards because an older event arrived.
- HTTP 429: wait and retry, doubling the gap and adding randomness.
- Do not resend a 400 unchanged. Do not blindly resend a call that timed out; check the state first.
- Webhooks missed during an outage can be replayed from the Razorpay Dashboard.
- The US version of the order docs says to create a new order after a failed payment. The Checkout guide says to reuse it, and we follow the guide. Confirm with `failure@razorpay` then success.

Docs: [API reference](https://razorpay.com/docs/api/), [Checkout guide](https://razorpay.com/docs/developer-tools/integrations/standard-checkout), [idempotent refunds](https://razorpay.com/docs/api/refunds/normal-refunds-idempotent), [payment recovery](https://razorpay.com/docs/payments/payment-gateway/payment-status-recovery).

## Fairness

- Seats go in the order requests reach the database.
- One active booking per account, and at most 5 holds an hour, so nobody can sit on seats.
- An unpaid seat returns to everyone after 5 minutes.
- The waitlist, once built, is first come first served.

## Task coverage

| The task asks for | Where |
|---|---|
| Login with access levels | Login and roles |
| Event details and availability | Landing page |
| Reserve and pay | `reserve_seat`, payment flow |
| Digital tickets and validation | Tickets, `check_in` |
| Abandoned reservations | Seat expiry |
| Monitor transactions and check-ins | `/admin`, `/scan` |
| High demand | Traffic spikes, load test |
| No overbooking, wrong charges or unfair denial | Constraints, payment flow, gate section |
| Deployed app, GitHub repo, README | Phases 0 and 7, README outline |

## Seat expiry

Expiry does not depend on a timer firing:

- Availability counts `CONFIRMED` plus `HELD` with `expires_at > now()`.
- `reserve_seat` releases stale holds before picking a seat.
- A pg_cron job every minute tidies statuses for the dashboard.

The countdown on screen is only a display, calculated from the server's `expires_at`.

## Traffic spikes

- Booking transactions are short and never call Razorpay while holding the lock.
- The event page reads one small availability query and refreshes every few seconds.
- A button disables while its request is running.
- On a server error the page says to retry, and retrying is safe.
- The website retries a failed reserve with growing, random delays and shows "busy, trying again".

No virtual waiting room in the core. Write in the README when you would add one (thousands of people at once) and why 100 seats does not need it.

## Pages

| Route | Who | What |
|---|---|---|
| `/` | all | Poster-style banner, event card, live seats left |
| `/login` | all | Student and Organizer cards, demo access |
| `/checkout` | attendee | Seat, countdown, pay button, release button |
| `/tickets` | attendee | QR ticket and payment status |
| `/scan` | volunteer, admin | Camera scanner, typed code, search by name or email |
| `/admin` | admin | Seats, revenue, check-ins, bookings, payments needing attention, reconcile button, CSV export |

## Look

- Landing page and event cards: bold fest poster. Very large condensed type, two or three strong colours on a dark base, a slight grain or tilt.
- Checkout, tickets, scanner and admin: white, one accent colour, lots of space, no decoration.
- Phone screens first. The scanner result fills the screen in green, amber (already used) or red.

## Unfair denial at the gate

- Scanner shows the holder's name and photo, so staff can compare with ID if someone says their screenshot was used first.
- Staff can search by name or email and check in manually, with a reason saved to the audit log.
- Admin can undo a wrong check-in, also logged.
- Bad venue internet is a stated limitation. Export the confirmed list to CSV before the event as a paper fallback.

## Phases

Finish and test each one before the next. Commit after each.

| # | Build | Done when |
|---|---|---|
| 0 | Accounts, Next.js app, first deploy | A blank page is live on Vercel |
| 1 | Schema, constraints, `reserve_seat`, concurrency test | 500 users try at once and exactly 100 holds exist |
| 2 | Two-card Google login, staff list, demo accounts, roles | A student is blocked from `/admin` and its APIs, even through the organizer card |
| 3 | Landing page, reserve, countdown, sold out | A hold expires and the seat comes back |
| 4 | Checkout, `confirm_booking`, webhook, reconcile, refunds | Every payment case in the test list passes |
| 5 | Tickets and QR | Each confirmed booking shows one unique QR |
| 6 | Scanner, admin dashboard, demo tools | The same QR scanned on two phones admits once, and the demo script runs start to finish |
| 7 | Visual polish, README, load test write-up | A friend books on their phone without help |
| 8 | Extra: email tickets | A booking sends a ticket; a mail failure does not undo the booking |
| 9 | Extra: waitlist | A freed seat goes to the first person waiting |

After phase 7 the project is ready to submit. Submit that version if time runs short.

## Extras design

### Email

Send after confirmation, outside the transaction. Store `email_sent_at`; the reconcile job retries failures.

### Waitlist

- `waitlist`: user_id (unique), created_at, status.
- When a seat frees up, the same transaction creates a 15-minute offer hold for the first person in line, so nobody can jump ahead. The email to them is sent after the transaction.
- Pressing pay starts the normal 5-minute timer.
- A missed offer moves to the next person.

## Test list

Use a second free Supabase project for tests, so demo data stays clean. A script signs fake webhooks with your webhook secret to replay cases Test Mode cannot produce.

- [ ] 500 users, 100 seats: exactly 100 holds, seat numbers all different
- [ ] One user, 10 parallel requests: one booking
- [ ] Pay with `success@razorpay`: confirmed, one ticket
- [ ] Pay with `failure@razorpay`: hold stays, user can retry
- [ ] Close the tab right after paying: webhook or reconcile confirms
- [ ] Same webhook three times: one ticket
- [ ] Webhook with a bad signature: rejected
- [ ] Forged success call from the browser: rejected
- [ ] Payment after expiry, seat free: confirmed
- [ ] Payment after expiry, sold out: refunded
- [ ] Second payment on a paid order: refunded
- [ ] Two simultaneous scans: one admitted
- [ ] Attendee calls admin API or database function directly: refused

## README outline

1. What it does, live link, student demo login (send the volunteer and admin demo passwords privately in the submission, since the repo is public)
2. Setup steps and environment variables
3. Architecture diagram and booking states
4. Decisions, each with the option rejected and why
5. Edge cases table: problem, handling, how tested
6. Load test result
7. Known limitations

## Accounts to create

| When | Account |
|---|---|
| Phase 0 | GitHub, Vercel, Supabase |
| Phase 2 | Google Cloud (OAuth client) |
| Phase 4 | Razorpay (test keys and a test webhook) |
| Phase 8 | A new Gmail with 2-step verification and an app password |

## Before the demo

- [ ] Open the Supabase dashboard a few days ahead. Free projects pause after about a week of low activity.
- [ ] Make one booking end to end on the live site.
- [ ] Check there are free seats and unused tickets to show.
- [ ] Have two phones ready for the double-scan demo.

## Interview questions to be able to answer

1. Two people click at the same instant for the last seat. What happens, line by line?
2. Why lock a row instead of counting seats in JavaScript?
3. Money left the account but the browser crashed. What happens?
4. Why is the browser's "success" not trusted?
5. What does idempotent mean, and where did you need it?
6. A payment arrives at minute 6. What do you do and why?
7. How do you stop a shared screenshot? What can you not stop?
8. What would change for 10,000 seats?
9. What did Claude get wrong, and how did you find out?
