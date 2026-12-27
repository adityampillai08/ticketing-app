# Fest ticketing app

Ticket booking and gate check-in for one college fest event: 100 seats, ₹199, 5-minute hold, Razorpay Test Mode. `plan.md` is the source of truth. Read it before starting work.

## About me

First-year CSE student, new to backend. Solo project. I want to ship first and learn after, but I will be interviewed on every decision, so keep the code simple enough for me to explain.

## Stack

Next.js (App Router), TypeScript, Tailwind, Supabase (Postgres and Auth), Razorpay, Vercel. Ask before adding any other service or large library. Everything must stay on free plans with no custom domain.

## Rules that must never break

- Seat changes happen only inside the Postgres functions in `plan.md`, never with read-then-write logic in TypeScript.
- Price and amount come from the database, never from the browser.
- A booking is confirmed only after server-side checks of signature, capture status, order id and amount.
- Payment handling and webhooks are safe to run twice.
- `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET` and the webhook secret stay server-side and out of git. Keep `.env.example` current.
- Every API route checks login and role on the server.
- Students and organizers have separate login cards, both using Google. The role comes from the `staff` table, never from which card was used.
- This is a website, not a native app. Build phone screens first and check desktop too.
- Only Razorpay test keys (`rzp_test_`).
- Demo tools work only for admins and only when `DEMO_MODE=true`, checked on the server.

## Razorpay

The task gives https://razorpay.com/docs/api/ as its reference. Before writing any payment code, read the current docs for that call and follow the "Razorpay API notes" in `plan.md`. If the docs disagree with the plan, tell me.

## How to work

- One phase from `plan.md` at a time. Before coding, tell me the steps in plain words. After, tell me how to check it myself, then stop.
- Database changes go in SQL migration files in `supabase/migrations/`.
- Check current official docs for Next.js, Supabase and Razorpay instead of relying on memory.
- When I need to do something on a website (keys, OAuth, webhooks), give numbered steps.
- Write a test for each booking or payment rule. Run tests, lint and build before saying a phase is done. Never weaken a test to make it pass.
- Commit at the end of each phase with a clear message.
- If `plan.md` is wrong or something is better done differently, say so and ask before changing course.

## Notes for my interview

After each phase, add to `docs/notes.md`: what was built, why this way, what else was considered, what can go wrong, and three questions an interviewer might ask with short answers. Use simple English and point to the files and functions involved.

## Keep track

Keep a "Progress" section at the bottom of this file with the finished phases and anything left open.

## Progress

- **Phase 0 (Setup & Deploy)**: Completed. Next.js app initialized, git repository set up and pushed to GitHub, project documentation created, build verified, and phase notes added.
- **Phase 1 (Schema, Constraints, reserve_seat, concurrency test)**: Completed. SQL migration with tables and constraints (removed duplicate staff table, kept staff_emails), reserve_seat function created, concurrency test script written and verified on test project (100 holds, 400 sold out, 309 retries safe).
- **Phase 2 (Two-card Google login, staff list, demo accounts, roles)**: Completed. `/login` page with Student and Organizer auth cards; role sync via `handle_new_user()` trigger in `supabase/migrations/002_auth_and_roles.sql`; `/api/auth/callback`, `/api/demo/login`, `/api/organizer` routes; `@supabase/ssr` used for server-side role checks; `/admin` (admin only) and `/scan` (volunteer+admin only) pages protected; all 11 role enforcement tests pass; `/denied` page for access denied; lint and build pass.
- **Phase 3 (Razorpay payment, email tickets, waitlist)**: Not started.
