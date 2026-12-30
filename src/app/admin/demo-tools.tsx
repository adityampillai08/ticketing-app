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
  const router = useRouter();

  async function run() {
    setMessage('Working...');
    const res = await fetch('/api/admin/demo', { method: 'POST', body: JSON.stringify({ action: chosen }) });
    setMessage(res.ok ? 'Done' : 'That did not work');
    setChosen('');
    router.refresh();
  }

  return (
    <section className="my-6 flex flex-wrap items-center gap-2">
      <h2 className="w-full text-lg font-bold">Demo tools</h2>
      {BUTTONS.map(([action, label]) => (
        <button key={action} onClick={() => setChosen(action)} className="rounded border px-3 py-2 text-sm">
          {label}
        </button>
      ))}
      {chosen && (
        <p className="w-full">
          Run “{BUTTONS.find(([a]) => a === chosen)?.[1]}”?{' '}
          <button onClick={run} className="underline">Yes</button>{' '}
          <button onClick={() => setChosen('')} className="underline">No</button>
        </p>
      )}
      {message && <p role="status" className="w-full">{message}</p>}
    </section>
  );
}
