import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Image from "next/image";
import Link from "next/link";

// Use Node.js runtime for full cookies() support with cacheComponents
export const runtime = 'nodejs';

// Check if user has volunteer or admin role
async function checkScannerAccess(): Promise<{ allowed: false; role?: string } | { allowed: true; role: string }> {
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
    return { allowed: false };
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

  const role = (profile?.role as 'attendee' | 'volunteer' | 'admin') || null;

  if (role !== 'volunteer' && role !== 'admin') {
    return { allowed: false, role };
  }

  return { allowed: true, role };
}

export default async function ScanPage() {
  const { allowed, role } = await checkScannerAccess();

  if (!allowed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
        <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
          <h1 className="text-3xl font-bold text-red-600">Access Denied</h1>
          <p>You need volunteer or admin role to use gate check-in. Your current role: {role ?? 'None'}</p>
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
            Gate Check-In
          </h1>
          <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Scan a QR code or enter ticket ID to check in an attendee.
          </p>
          <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-8 w-full max-w-md">
            <div className="flex flex-col items-center gap-4">
              <input
                type="text"
                placeholder="Enter ticket ID or scan QR..."
                className="w-full px-4 py-3 border rounded dark:bg-gray-800 dark:text-white"
                required
              />
              <button
                className="bg-blue-600 text-white px-6 py-3 rounded hover:bg-blue-700 transition-colors"
                disabled
              >
                Check In
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-4 text-sm text-zinc-600 dark:text-zinc-400 mt-6">
            <Link
              href="/login"
              className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
            >
              ← Back to home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}