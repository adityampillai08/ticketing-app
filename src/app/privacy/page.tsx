import Link from "next/link";

// Force Node.js runtime for server-side logic
export const runtime = 'nodejs';

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 font-sans dark:bg-black dark:text-white">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <h1 className="text-3xl font-bold text-purple-600">Privacy Policy</h1>

        <div className="flex flex-col gap-4 text-left text-zinc-600 dark:text-zinc-400">
          <section>
            <h2 className="text-xl font-semibold mb-2">What We Get from Google Sign-In</h2>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li><strong>Name:</strong> Your full name, as provided by Google</li>
              <li><strong>Email:</strong> Your email address (e.g., name@college.edu)</li>
              <li><strong>Photo:</strong> Your profile picture from Google</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-2">Why We Get It</h2>
            <p>
              We use this information to identify you for ticket booking, display your name
              at check-in, and prevent duplicate bookings. We do not share this information
              with third parties.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-2">Where It Is Stored</h2>
            <p>
              Your data is stored in the Supabase database for the ticketing app. This is a
              PostgreSQL database hosted on Supabase. We retain your data only for the duration
              of the event and for record-keeping purposes after the event.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-2">Who Can See It</h2>
            <p>
              Only you and authorized event organizers can see your name and email. Your booking
              history is visible only to you when logged in. Organizers see names and emails
              for check-in purposes but not booking timestamps or payment details.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-2">Data Deletion</h2>
            <p>
              To request deletion of your data, email the event organizers. We will delete your
              profile information within 30 days of your request.
            </p>
          </section>

          <div className="flex flex-col gap-2 text-sm pt-4">
            <Link
              href="/"
              className="font-medium underline underline-offset-2 hover:text-purple-600"
            >
              &larr; Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}