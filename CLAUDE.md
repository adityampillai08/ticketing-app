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
- Students and organizers have separate login cards, both using Google. The role comes from `profiles.role`, set from the `staff_emails` list, never from which card was used.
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

- Phase 0 (setup and deploy): complete. Vercel deployment confirmed.
- Phase 1 (schema, reserve_seat, concurrency test): complete.
- Phase 2 (login and roles): complete. Google login tested, migration 002 applied, seed data on main project.
- Phase 3 (landing page, reserve, countdown, release, sold out): complete.
- Phase 4 onwards: not started.

## Lessons from earlier sessions
- Don't say something works unless you ran it. Show raw output.
- Tests passed while browser login and buttons were broken. Test through the app's own routes and check forms send their fields.
- Login uses the helpers in src/lib/supabase-server.ts. No hand-made cookies.
- .env.local is the main project and .env.test.local is test. Never edit either.
- The folder name has a space: use relative paths with forward slashes.
