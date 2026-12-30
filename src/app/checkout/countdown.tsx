'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

// Display only. The database decides when the hold really ends.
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

  return (
    <p className="text-lg font-medium text-muted-foreground">
      Held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </p>
  );
}