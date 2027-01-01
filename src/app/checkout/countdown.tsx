'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

// Display-only countdown ring. The database decides when the hold expires.
export default function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const router = useRouter();

  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, router]);

  const minutes = Math.floor(left / 60);
  const secs = String(left % 60).padStart(2, '0');

  let ringColor = 'green';
  if (minutes < 1) {
    ringColor = 'red';
  } else if (minutes < 2) {
    ringColor = 'amber';
  }

  return (
    <div className="relative w-24 h-24">
      <svg className="w-full h-full" viewBox="0 0 24 24">
        <circle
          cx="12"
          cy="12"
          r="8"
          stroke={ringColor === 'green' ? '#22c55e' : ringColor === 'amber' ? '#f59e0b' : '#ef4444'}
          strokeWidth={2}
          fill="none"
          style={{ strokeDasharray: '50.27', strokeDashoffset: `${(left / seconds) * 50.27}` }}
        />
      </svg>
      <p className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-sm font-medium text-muted-foreground">
        {minutes}:{secs}
      </p>
    </div>
  );
}