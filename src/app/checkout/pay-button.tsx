'use client';

import { useState } from 'react';

type Reply = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if ('Razorpay' in window) return resolve();
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error('Could not load Razorpay')); };
    document.body.appendChild(script);
  });
}

export default function PayButton({ rupees }: { rupees: number }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm(r: Reply) {
    setMessage('Confirming your payment...');
    try {
      const res = await fetch('/api/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      });
      const body = await res.json();
      if (body.success) window.location.assign('/tickets');
      else setMessage(body.error);
    } catch {
      setMessage('Could not confirm yet. If money was taken, do not pay again.');
    }
  }

  async function pay() {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/checkout', { method: 'POST' });
      const order = await res.json();
      if (!res.ok) throw new Error(order.error);
      await loadRazorpay();
      const Razorpay = (window as unknown as { Razorpay: new (o: object) => { open(): void } }).Razorpay;
      new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: 'INR',
        name: 'Afterglow ’27',
        handler: confirm,
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Something went wrong');
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={pay} disabled={busy} className="w-full rounded-full bg-purple-600 px-5 py-3 font-bold text-white disabled:opacity-50">
        Pay ₹{rupees}
      </button>
      {message && <p role="status">{message}</p>}
    </>
  );
}
