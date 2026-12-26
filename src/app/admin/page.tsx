import Image from "next/image";
import Link from "next/link";

export default function AdminPage() {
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
            <div className="p-4 bg-gray-100 dark:bg-gray-700 rounded">
              <h3>Check-ins</h3>
              <p>View gate check-in records</p>
            </div>
            <div className="p-4 bg-gray-100 dark:bg-gray-700 rounded">
              <h3>Exports</h3>
              <p>Export attendance data</p>
            </div>
          </div>
          <div className="flex flex-col gap-4 text-sm text-zinc-600 dark:text-zinc-400 mt-6">
            <Link
              href="/"
              className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
            >
              ← Back to home
            </Link>
            <Link
              href="/organizer"
              className="font-medium underline underline-offset-2 hover:text-green-600 dark:hover:text-green-400"
            >
              ← Back to organizer
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}