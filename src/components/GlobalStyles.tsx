'use client';
import { useEffect } from 'react';

export default function GlobalStyles() {
  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      @keyframes fade-rise {
        from { opacity: 0; transform: translateY(20px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .animate-fade-rise {
        animation: fade-rise 0.8s ease-out forwards;
      }
      @media (prefers-reduced-motion: reduce) {
        .animate-fade-rise { animation: none; }
      }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);
  return null;
}
