import { getUserAndRole } from '@/lib/supabase-server';
import Scanner from './scanner';

// Server part: checks the role before any scanner is sent to the browser
export default async function ScanPage() {
  const { role } = await getUserAndRole();

  if (role !== 'volunteer' && role !== 'admin') {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Access Denied</h1>
        <p className="mt-2 text-muted-foreground">Gate check-in is for volunteers and admins.</p>
        <a href="/login" className="mt-4 inline-block underline">Go to login</a>
      </main>
    );
  }

  return <Scanner />;
}