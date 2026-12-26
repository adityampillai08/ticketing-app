# Phase 0 Notes: Setup and Deployment

## What was built
- Initialized Next.js (App Router) with TypeScript and Tailwind CSS.
- Set up the project repository with Git and created `plan.md` and `CLAUDE.md` as the source of truth.

## Why this way
- Next.js App Router allows us to collocate server-side logic and frontend components cleanly in a single repo.
- Tailwind CSS provides rapid styling without heavy UI component libraries.

## What else was considered
- Remix or Vite SPA: Next.js was chosen because it's standard, has built-in server actions, and deploys natively to Vercel.

## What can go wrong
- Environment variables missing on Vercel deployment.
- Node version mismatch between local and Vercel.

## Interview Questions & Answers

1. **Why Next.js instead of a separate backend and frontend?**
   - **Answer:** For a solo 100-seat ticketing app, having both in one Next.js repo makes deployment and type-sharing simple without managing CORS or multiple services.

2. **Why deploy on Vercel?**
   - **Answer:** It provides free HTTPS out-of-the-box, which is required for secure authentication (Google OAuth) and webhook callbacks (Razorpay).

3. **Where do configuration and plans live?**
   - **Answer:** `plan.md` is our strict source of truth, and `CLAUDE.md` provides project-specific guardrails for development.
