import { getUserAndRole } from '@/lib/supabase-server';
import Link from "next/link";

// Use Node.js runtime for full cookies() support with cacheComponents
export const runtime = 'nodejs';

export default async function AdminPage() {
  const { user, role } = await getUserAndRole();

  if (!user || role !== 'admin') {
    // Return access denied page - no protected content shown
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-gray-800">
          <h1 className="text-3xl font-bold text-red-600 mb-4">Access Denied</h1>
          <p>You need admin role. Your current role: {role ?? 'None'}</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
      <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6">
        <h1 className="text-3xl font-semibold mb-4">Admin Dashboard</h1>
        <p className="text-zinc-400 mb-8">Welcome admin! You can manage ticket availability, view revenue, and check in attendees here.</p>
        <div className="grid grid-cols-1 gap-4 mb-8">
          <div>
            <h3>Seats</h3>
            <p>Manage ticket availability</p>
          </div>
          <div>
            <h3>Revenue</h3>
            <p>View collected revenue</p>
          </div>
        </div>
        <div className="mt-6">
          <Link href="/scan" className="underline">
            ← Back to scan
          </Link>
          <Link href="/login" className="underline mt-2">
            Login Again
          </Link>
        </div>
      </main>
    </div>
  );
}