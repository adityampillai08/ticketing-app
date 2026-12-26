import Image from "next/image";
import Link from "next/link";

export default function DeniedPage() {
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
          <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-red-600 dark:text-red-400">
            Access Denied
          </h1>
          <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            You don't have permission to access this page. Only organizers and admins can view this page.
          </p>
          <div className="flex flex-col gap-4 text-sm text-zinc-600 dark:text-zinc-400">
            <Link
              href="/"
              className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
            >
              Go to Home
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