# Plan: Frontend Polish (Phase 7)

## Context
Improve the visual design and user experience of the application as per the requirements: bold fest poster for the landing page, clean and minimal for checkout, tickets, scan, and admin. Ensure phone-first responsiveness, improve navigation, and update the branding.

## Approach
1. **Design System (Tailwind 4):** Add design tokens in `src/app/globals.css` (using `@theme inline` blocks for Tailwind 4).
2. **Create Branch:** Create a new `frontend` branch from `organizer`.
3. **Update Layout:** Update `src/app/layout.tsx` with:
   - Custom favicon from `public/afterglow.svg` (rename from `globe.svg` or use existing `file.svg` for fest-themed icon)
   - Custom title "Afterglow '27 Ticketing"
   - Global font (use `next/font` local or Google)
   - Sign out POST route at `/api/signout` (uses `sessionClient()` to sign out)
4. **Update Landing Page:** Update `src/app/page.tsx` with bold fest poster design:
   - Strong colors (purple, orange, blue) on dark background
   - Large condensed typography
   - "My Ticket" link for logged-in users with confirmed booking
5. **Update Login Page:** Update `src/app/login/page.tsx` with consistent styling:
   - Keep demo forms' fields (`who`, `email`, `password`) and action `/api/demo/login`
   - Keep Google login links as-is
6. **Update Checkout Page:** Apply clean/minimal design to `src/app/checkout/page.tsx` with proper tap targets
7. **Update Tickets Page:** Apply clean/minimal design to `src/app/tickets/page.tsx`
8. **Update Scan Page:** Apply clean/minimal design to `src/app/scan/page.tsx` with result overlay colors (green/amber/red)
9. **Update Admin Page:** Apply clean/minimal design to `src/app/admin/page.tsx` including demo tools
10. **Update Denied Page:** Apply clean/minimal design to `src/app/denied/page.tsx`
11. **Update Privacy Page:** Apply clean/minimal design to `src/app/privacy/page.tsx`
12. **Navigation:** Add role-based navigation in layout showing "My Ticket", "Scan", "Admin" as appropriate

## Critical Files to Modify
- `src/app/globals.css` (Design tokens)
- `src/app/layout.tsx` (Navigation, branding, favicon)
- `src/app/page.tsx` (Landing page poster)
- `src/app/login/page.tsx` (Login design)
- `src/app/checkout/page.tsx` (Checkout/minimal design)
- `src/app/tickets/page.tsx` (Tickets/minimal design)
- `src/app/scan/page.tsx` (Scanner/minimal design)
- `src/app/admin/page.tsx` (Admin/minimal design)
- `src/app/denied/page.tsx` (Denied/minimal design)
- `src/app/privacy/page.tsx` (Privacy/minimal design)
- `public/afterglow.svg` (New favicon - rename from globe.svg or file.svg)
- `supabase/migrations/003-add-signout.sql` (Sign out route handler - if needed, or use existing auth helpers)

## New API Route
- `src/app/api/signout/route.ts` - POST route for sign out using `sessionClient()`

## Verification
- **Visual Check:** Navigate through all routes on both mobile (375px) and desktop views with Chrome DevTools.
- **Functionality Check:** Ensure all forms (login, reserve, pay, scan, etc.) remain functional and maintain their original action/method/field names.
- **Tests:** Run `npm run lint` and `npm run build` to ensure no regressions.
- **Check-in:** Manual review of the "My Ticket" link and sign-out flow (POST via route handler).
- **Commit:** Commit with message "Phase 7: frontend polish - design updates and navigation"
- **Push:** Push to `frontend` branch (do not merge).

## Notes
- Using Tailwind 4, design tokens go in `globals.css` with `@theme inline` blocks
- Fonts: Using existing Geist from `next/font/google` (no remote images for fonts/icons)
- Sign out is POST-only to prevent GET-based sign out
- Navigation links are server-rendered, role-aware