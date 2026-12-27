import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Image from "next/image";
import Link from "next/link";

// Use Node.js runtime for full cookies() support with cacheComponents
export const runtime = 'nodejs';

// Check if user has admin role
async function checkAdmin(): Promise<'attendee' | 'volunteer' | 'admin' | null> {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {
          // Set cookies won't be used in this page, but required by the type
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  // Use service role to read profiles
  const adminClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => [],
        setAll: () => {
          // No-op for admin client
        },
      },
    }
  );

  const { data: profile } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  return profile?.role as 'attendee' | 'volunteer' | 'admin' || null;
}

export default async function AdminPage() {
  const role = await checkAdmin();

  if (role !== 'admin') {
    // Return access denied page - no protected content shown
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
        <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
          <h1 className="text-3xl font-bold text-red-600">Access Denied</h1>
          <p>You need admin role. Your current role: {role ?? 'None'}</p>
          <Link href="/login" className="underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <Image
          className="dark:invert h-5 w-[100px]"
          src="/next.svg"
          alt="Next.js logo"
          width={100}
          height={20}
          priority
        />
        <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
          <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
            Admin Dashboard
          </h1>
          <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Welcome admin! You can manage seats, view revenue, and check in attendees here.
          </p>
          <div className="grid grid-cols-2 gap-4 w-full max-w-md">
            <div className="p-4 bg-gray-100 dark:bg-gray-700 rounded">
              <h3>Seats</h3>
              <p>Manage ticket availability</p>
            </div>
            <div className="p-4 bg-gray-100 dark:bg-gray-700 rounded">
              <h3>Revenue</h3>
              <p>View collected revenue</p>
            </div>
          </div>
          <div className="flex flex-col gap-4 text-sm text-zinc-600 dark:text-zinc-400 mt-6">
            <Link
              href="/scan"
              className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
            >
              ← Back to scan
            </Link>
            <Link
              href="/login"
              className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
            >
              Login Again
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}