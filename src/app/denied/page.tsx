import Link from "next/link";

// Force Node.js runtime for server-side logic
export const runtime = 'nodejs';

export default async function DeniedPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams || {};

  const getTitle = () => {
    if (reason === 'not_organizer') return 'Not an Organizer Account';
    return 'Access Denied';
  };

  const getMessage = () => {
    if (reason === 'not_organizer') {
      return 'You used the Organizer card, but your Google account is not authorized for organizer access. Only staff emails with verified accounts can access organizer features.';
    }
    return 'You don&#39;t have permission to access this page. Only admins can view this page.';
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
      <main className="flex flex-1 w-full max-w-md flex-col items-center justify-between py-32 px-6 bg-muted">
        <h1 className="text-3xl font-bold text-destructive mb-4">
          {getTitle()}
        </h1>
        <p className="text-lg text-muted-foreground mb-4">
          {getMessage()}
        </p>
        <div className="flex flex-col gap-4 text-sm text-muted-foreground">
          <Link
            href="/login"
            className="font-medium underline underline-offset-2 hover:text-primary"
          >
            Go to Login
          </Link>
          <Link
            href="/"
            className="font-medium underline underline-offset-2 hover:text-accent"
          >
            &larr; Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}