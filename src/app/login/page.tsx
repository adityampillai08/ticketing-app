import Image from "next/image";
import Link from "next/link";

// Force Node.js runtime for cookie access
export const runtime = 'nodejs';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        {/* Event Name */}
        <h1 className="text-4xl font-bold text-center sm:text-left">
          Afterglow&apos;27
        </h1>

        {/* Login Cards */}
        <div className="flex w-full max-w-md flex-col gap-4">
          {/* Student Card - continues to Google OAuth */}
          <Link
            href="/api/auth/google?type=student"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-white transition-colors hover:bg-blue-700"
          >
            <span className="text-xl">🎓</span>
            <span className="text-lg font-medium">Student</span>
          </Link>

          {/* Organizer Card - continues to Google OAuth */}
          <Link
            href="/api/auth/google?type=organizer"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-green-600 px-5 py-3 text-white transition-colors hover:bg-green-700"
          >
            <span className="text-xl">🌟</span>
            <span className="text-lg font-medium">Organizer</span>
          </Link>

          {/* Demo Access Section */}
          <div className="flex flex-col gap-2 rounded-lg border border-orange-300 bg-orange-50 px-5 py-3 dark:bg-orange-900/20">
            <div className="flex items-center justify-center gap-2">
              <span className="text-xl">🎫</span>
              <span className="font-medium text-orange-800 dark:text-orange-200">Demo Access</span>
            </div>
            <p className="text-xs text-orange-700 dark:text-orange-300">
              Use demo credentials to test without Google sign-in
            </p>
            {/* Demo student login */}
            <Link
              href="/api/demo/login"
              className="w-full rounded-md bg-orange-600 px-4 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-orange-700"
            >
              Continue as demo student
            </Link>
            {/* Demo volunteer/admin login form */}
            <div className="mt-3 border-t border-orange-400 pt-2">
              <p className="mb-2 text-xs text-orange-700 dark:text-orange-300">Or enter credentials:</p>
              <form action="/api/demo/login" method="get" className="flex flex-col gap-2">
                <input
                  type="email"
                  name="email"
                  placeholder="email"
                  required
                  className="rounded border border-orange-300 bg-white px-3 py-1 text-sm dark:bg-gray-800 dark:text-white"
                />
                <input
                  type="password"
                  name="password"
                  placeholder="password"
                  required
                  className="rounded border border-orange-300 bg-white px-3 py-1 text-sm dark:bg-gray-800 dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded bg-orange-600 px-3 py-1 text-xs font-medium hover:bg-orange-700"
                >
                  Login as volunteer/admin
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          <p>By continuing, you agree to our terms of service.</p>
        </div>
      </main>
    </div>
  );
}