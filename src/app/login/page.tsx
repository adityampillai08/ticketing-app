const card = 'w-full rounded-full px-5 py-3 text-center text-lg font-medium text-white';
const field = 'rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-white';
const button = 'rounded bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-500 transition-colors';

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-4 bg-black px-6 py-12 text-white">
      <h1 className="text-4xl font-bold text-center">Afterglow&nbsp;&apos;27</h1>

      {/* Plain links, so Next.js does not prefetch the sign-in routes */}
      <a href="/api/auth/google?type=student" className={`${card} bg-blue-600 hover:bg-blue-500 transition-colors`}>
        Student: continue with Google
      </a>
      <a href="/api/auth/google?type=organizer" className={`${card} bg-green-600 hover:bg-green-500 transition-colors`}>
        Organizer: continue with Google
      </a>

      <h2 className="mt-4 font-medium text-lg">Demo access</h2>
      <form action="/api/demo/login" method="post" className="flex flex-col">
        <input type="hidden" name="who" value="student" />
        <button type="submit" className={button}>Continue as demo student</button>
      </form>

      <form action="/api/demo/login" method="post" className="flex flex-col gap-2">
        <input type="email" name="email" placeholder="Email" required className={field} />
        <input type="password" name="password" placeholder="Password" required className={field} />
        <button type="submit" className={button}>Log in as demo volunteer or admin</button>
      </form>
    </main>
  );
}