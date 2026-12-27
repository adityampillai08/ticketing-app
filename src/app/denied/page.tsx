import Link from "next/link";

// Force Node.js runtime for server-side logic
export const runtime = 'nodejs';

export default function DeniedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <h1 className="text-3xl font-bold text-red-600">
          Access Denied
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 mb-4">
          You don&#39;t have permission to access this page. Only admins can view this page.
        </p>
        <div className="flex flex-col gap-4 text-sm text-zinc-600 dark:text-zinc-400">
          <Link
            href="/login"
            className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
          >
            Go to Login
          </Link>
          <Link
            href="/"
            className="font-medium underline underline-offset-2 hover:text-zinc-400"
          >
            &larr; Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}