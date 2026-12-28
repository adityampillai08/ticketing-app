import { getUserAndRole } from '@/lib/supabase-server';
import Link from "next/link";

// Force Node.js runtime for server-side logic
export const runtime = 'nodejs';

export default async function ScanPage() {
  const { user, role } = await getUserAndRole();

  if (!user || (role !== 'volunteer' && role !== 'admin')) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
        <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6 bg-gray-800">
          <h1 className="text-3xl font-bold text-red-600 mb-4">Access Denied</h1>
          <p>You need volunteer or admin role to use gate check-in. Your current role: {role ?? 'None'}</p>
          <Link href="/login" className="mt-4 underline">Go to Login</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white">
      <main className="flex flex-1 w-full max-w-xs flex-col items-center justify-between py-24 px-6">
        <h1 className="text-3xl font-semibold mb-4">Gate Check-In</h1>
        <p className="text-zinc-400 mb-8">Scan a QR code or enter ticket ID to check in an attendee.</p>
        <div className="bg-gray-200 dark:bg-gray-700 rounded-lg p-6 w-full max-w-md">
          <div className="flex flex-col items-center gap-3">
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
        <div className="flex flex-col gap-3 text-sm text-zinc-400 mt-6">
          <Link href="/login" className="underline">
            ← Back to home
          </Link>
        </div>
      </main>
    </div>
  );
}