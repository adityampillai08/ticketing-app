'use client';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';

// The camera only exists in the browser
const Camera = dynamic(
  () => import('@yudiel/react-qr-scanner').then((m) => m.Scanner),
  { ssr: false }
);

type Result = {
  status: string;
  message: string;
  seat_no?: number;
  attendee_name?: string;
  checked_in_at?: string;
  checked_in_by?: string;
};

const COLORS: Record<string, string> = {
  admitted: 'bg-green-700',
  already_used: 'bg-amber-600',
};

export default function Scanner() {
  const [result, setResult] = useState<Result | null>(null);
  const [code, setCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const busy = useRef(false); // stops one QR being sent twice

  async function checkIn(token: string) {
    if (busy.current || !token.trim()) return;
    busy.current = true;
    try {
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() }),
      });
      const body = await res.json();
      if (!res.ok && !body.status) throw new Error();
      setResult(body);
    } catch {
      setResult({ status: 'error', message: 'Could not check the ticket. Try again.' });
    }
  }

  function scanNext() {
    busy.current = false;
    setResult(null);
    setCode('');
  }

  if (result) {
    return (
      <main className={`flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center text-white ${COLORS[result.status] ?? 'bg-red-700'}`}>
        <h1 className="text-4xl font-black">{result.message}</h1>
        {result.seat_no && <p className="text-3xl">Seat {result.seat_no}</p>}
        {result.attendee_name && <p className="text-xl">{result.attendee_name}</p>}
        {result.status === 'already_used' && result.checked_in_at && (
          <p>
            Checked in {new Date(result.checked_in_at).toLocaleTimeString()} by {result.checked_in_by}
          </p>
        )}
        <button onClick={scanNext} className="mt-6 w-full max-w-xs rounded-full bg-white px-6 py-4 text-xl font-bold text-black">
          Scan next
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 px-6 py-8">
      <h1 className="text-center text-2xl font-bold">Gate check-in</h1>
      <Camera
        onScan={(codes) => codes[0] && checkIn(codes[0].rawValue)}
        onError={(e) => setCameraError(e instanceof Error ? e.message : String(e))}
      />
      {cameraError && <p className="text-destructive">Camera problem: {cameraError}</p>}
      <form
        onSubmit={(e) => { e.preventDefault(); checkIn(code); }}
        className="flex flex-col gap-2"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Or type the ticket code"
          className="rounded border border-border bg-background px-3 py-3 text-base"
        />
        <button
          type="submit"
          className="rounded bg-primary px-4 py-3 font-bold text-primary-foreground"
        >
          Check in
        </button>
      </form>
    </main>
  );
}