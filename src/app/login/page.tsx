const card = 'w-full rounded-2xl px-5 py-4 text-center text-base font-semibold text-white shadow-md transition-all';
const field = 'rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary';
const button = 'rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity shadow-md cursor-pointer';

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md flex-col justify-center gap-6 px-6 py-12 text-foreground">
      <div className="text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground mb-2">Afterglow&nbsp;&apos;27</h1>
        <p className="text-sm text-muted-foreground">Sign in to book your festival pass</p>
      </div>

      <div className="bg-muted/50 border border-border rounded-3xl p-6 shadow-xl flex flex-col gap-4">
        {/* Plain links, so Next.js does not prefetch the sign-in routes */}
        <a href="/api/auth/google?type=student" className={`${card} bg-blue-600 hover:bg-blue-500`}>
          Student: continue with Google
        </a>
        <a href="/api/auth/google?type=organizer" className={`${card} bg-emerald-600 hover:bg-emerald-500`}>
          Organizer: continue with Google
        </a>

        <hr className="border-border my-2" />

        <h2 className="font-semibold text-base text-foreground">Demo access</h2>
        <form action="/api/demo/login" method="post" className="flex flex-col">
          <input type="hidden" name="who" value="student" />
          <button type="submit" className={button}>Continue as demo student</button>
        </form>

        <form action="/api/demo/login" method="post" className="flex flex-col gap-3 mt-1">
          <input type="email" name="email" placeholder="Email" required className={field} />
          <input type="password" name="password" placeholder="Password" required className={field} />
          <button type="submit" className={button}>Log in as demo volunteer or admin</button>
        </form>
      </div>
    </main>
  );
}
