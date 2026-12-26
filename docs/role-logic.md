## Item 2: Cookie-based Role Logic Explanation

**Problem:** The previous implementation used cookie-based role persistence (`response.cookies.set('user_role', userRole, ...)`), which means the role was stored in a browser cookie and trusted on subsequent requests. This is insecure because:

- A user could manually modify the cookie to claim a different role
- The role could become stale if the `staff_emails` table is updated but the cookie isn't refreshed
- The CLAUDE.md rule states: "Students and organizers have separate login cards, both using Google. The role comes from the `staff` table, never from which card was used."

**Fix:** Replace cookie-based role persistence with server-side database checks on every protected page and API route.

### New Approach: Server-Side Role Verification

Every API route and protected page must verify the role from the `profiles` table on the server, using the Supabase Auth user ID. The flow is:

1. User signs in (Google or demo)
2. Supabase Auth creates/updates the profile via the `handle_new_user()` trigger
3. The role is determined by checking if the user's email exists in `staff_emails`
4. **On every API call or page visit**, the server fetches the profile role from the database
5. Never trust a role from a cookie, request body, or client-side storage

### Implementation Pattern

**API Route Example:**
```typescript
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  
  // Get the authenticated user
  const { data: { user} } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  // <-- DATABASE CHECK: Always read role from profiles table -->
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  
  const userRole = profile?.role || 'attendee';
  
  // Role-based access control
  if (userRole !== 'admin') {
    return NextResponse.json({ error: 'Role required: admin' }, { status: 403 });
  }
  
  return NextResponse.json({ data: ... });
}
```

**Page Component Example (using useEffect):**
```typescript
import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

function ProtectedPage() {
  const [userRole, setUserRole] = useState<'attendee' | 'volunteer' | 'admin'>('attendee');
  const [isLoading, setIsLoading] = useState(true);
  
  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    
    async function fetchRole() {
      const { data: { user} } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        setUserRole(profile?.role || 'attendee');
      }
      setIsLoading(false);
    }
    
    fetchRole();
  }, []);
  
  if (isLoading) return <div>Loading...</div>;
  if (userRole !== 'admin') return <div>Access denied</div>;
  
  return <div>Admin content</div>;
}
```

### Key Principles

1. **Never store role in a cookie** - The only thing in a cookie should be a session identifier (`supabase-auth-token`), not role data.

2. **Always query the database on every request** - The `profiles` table is the source of truth for roles.

3. **Role sync happens at sign-in only** - The `handle_new_user()` trigger fires when Supabase Auth creates/updates a user record (on sign-in or invite). It checks `staff_emails` and sets the role. It does NOT fire on every page view.

4. **If a staff email is removed**, the user's role will be demoted to `attendee` at their **next sign-in** (when the trigger fires again), not immediately.

5. **Users cannot change their own role** - The `prevent_role_tampering()` trigger blocks any UPDATE to the `role` column in `profiles` when executed as `authenticated` user.

### Revised Demo Login Route (no cookies)

The `/api/demo/login` route should NOT set a `user_role` cookie. Instead, it should sign in the user and let them be redirected, with the role read from the database on the next page visit.

```typescript
// BEFORE (INCORRECT - setting cookie):
response.cookies.set('user_role', userRole, { path: '/', httpOnly: true, maxAge: 60 * 60 * 24 * 30 });

// AFTER (CORRECT - no cookie, role read from DB on every request):
// Just redirect - the role will be read from profiles table on the next page/API call
return NextResponse.redirect(new URL(redirectUrl, request.url));
```

### Summary

- **Source of truth:** `profiles` table (synced from `staff_emails` via trigger at sign-in)
- **Never trust:** Cookies, request body, client-side storage for role data
- **Pattern:** On every protected route, `supabase.auth.getUser()` → `supabase.from('profiles').select('role')` → check role
- **Demotion:** If email removed from `staff_emails`, demote at next sign-in via `handle_new_user()` trigger