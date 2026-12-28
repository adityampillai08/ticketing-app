export default function LoginPage() {
  const card = 'w-full rounded-md px-4 py-3 text-center text-base font-medium text-white';
  const field = 'w-full rounded border border-zinc-500 bg-zinc-900 px-4 py-2 text-sm text-white mb-3';
  const button = 'w-full rounded bg-orange-600 px-4 py-2 text-sm font-medium text-white';

  return (
    <main className="mx-auto flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-900 px-4 py-8 text-white">
      <h1 className="text-3xl font-bold mb-6">Afterglow ’27</h1>

      {/* Plain links, so Next.js does not prefetch the sign-in routes */}
      <a href="/api/auth/google?type=student" className={card} style={{backgroundColor: 'blue-600'}}>
        Student: continue with Google
      </a>
      <a href="/api/auth/google?type=organizer" className={card} style={{backgroundColor: 'green-600'}}>
        Organizer: continue with Google
      </a>

      <h2 className="mt-4 font-medium text-sm">Demo access</h2>
      <form action="/api/demo/login" method="post" className="flex flex-col w-full max-w-md">
        <button type="submit" className={button}>Continue as demo student</button>
      </form>

      <form action="/api/demo/login" method="post" className="flex flex-col gap-2 w-full max-w-md">
        <input type="email" name="email" placeholder="Email" required className={field} />
        <input type="password" name="password" placeholder="Password" required className={field} />
        <button type="submit" className={button}>Log in as demo volunteer or admin</button>
      </form>
    </main>
  );
}
