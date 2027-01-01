'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const BUTTONS = [
  ['fill', 'Fill seats (leave 2)'],
  ['short', '60-second hold'],
  ['normal', '5-minute hold'],
  ['reset', 'Reset demo data'],
];

export default function DemoTools() {
  const [chosen, setChosen] = useState('');
  const [message, setMessage] = useState('');
  const [seatsFilled, setSeatsFilled] = useState<number | null>(null);
  const router = useRouter();

  async function run() {
    setMessage('Working...');
    setSeatsFilled(null);
    const res = await fetch('/api/admin/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: chosen })
    });

    if (res.ok) {
      try {
        const data = await res.json();
        if (chosen === 'fill' && typeof data.added === 'number') {
          setSeatsFilled(data.added);
          if (data.added === 0) {
            setMessage('Warning: No seats were filled already');
          } else {
            setMessage(`Done. ${data.added} seats filled, ${data.free} free.`);
          }
        } else {
          setMessage('Done');
        }
      } catch {
        setMessage('Done');
      }
    } else {
      setMessage('That did not work');
    }

    setChosen('');
    router.refresh();
  }

  return (
    <section className="my-6 flex flex-wrap items-center gap-2 w-full max-w-md">
      <h2 className="w-full text-lg font-bold">Demo tools</h2>
      {BUTTONS.map(([action, label]) => (
        <button
          key={action}
          onClick={() => {
            setChosen(action);
            setMessage('');
          }}
          className="rounded border border-border px-3 py-2 text-sm hover:bg-muted transition-colors"
        >
          {label}
        </button>
      ))}
      {chosen && (
        <p className="w-full text-sm">
          Run &apos;{BUTTONS.find(([a]) => a === chosen)?.[1]}&apos;?{' '}
          <button onClick={run} className="underline hover:text-primary">Yes</button>{' '}
          <button onClick={() => setChosen('')} className="underline hover:text-accent">No</button>
        </p>
      )}
      {seatsFilled !== null && chosen === 'fill' && (
        <p className="text-sm text-primary">
          Seats filled: {seatsFilled}
        </p>
      )}
      {message && <p role="status" className="w-full">{message}</p>}
    </section>
  );
}