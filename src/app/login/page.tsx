import Image from "next/image";
import Link from "next/link";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <Image
          className="dark:invert h-12 w-[140px]"
          src="/next.svg"
          alt="Next.js logo"
          width={140}
          height={24}
          priority
        />

        <div className="flex flex-col items-center gap-8 w-full">
          {/* Student Card */}
          <div
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 text-white transition-colors hover:bg-blue-700"
          >
            <Image
              className="dark:invert h-[20px] w-6"
              src="/student.svg"
              alt="Student"
              width={20}
              height={20}
            />
            <span>Student</span>
          </div>

          {/* Organizer Card */}
          <div
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-green-600 px-5 text-white transition-colors hover:bg-green-700"
          >
            <Image
              className="dark:invert h-[20px] w-6"
              src="/organizer.svg"
              alt="Organizer"
              width={20}
              height={20}
            />
            <span>Organizer</span>
          </div>

          {/* Demo Access Section */}
          <div className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-orange-500 px-5 text-white transition-colors hover:bg-orange-600" title="Demo Access">
            <Image
              className="dark:invert h-[20px] w-6"
              src="/demo.svg"
              alt="Demo"
              width={20}
              height={20}
            />
            <span>Demo</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 text-sm text-zinc-600 dark:text-zinc-400">
          <p>By continuing, you agree to our terms of service.</p>
          <a
            href="/api/auth/callback"
            className="font-medium underline underline-offset-2 hover:text-blue-600 dark:hover:text-blue-400"
          >
            Continue with Google
          </a>
          <span>|</span>
          <a
            href="/demo/login"
            className="font-medium underline underline-offset-2 hover:text-orange-400 dark:hover:text-orange-300"
          >
            Continue as demo
          </a>
        </div>
      </main>
    </div>
  );
}