/**
 * Razorpay API utility for the Fest ticketing app
 *
 * All Razorpay calls go through a client object, so tests can pass a fake one.
 * The real client talks to https://api.razorpay.com/v1 with basic auth.
 */

import crypto from 'crypto';

// The shape every caller depends on. A fake client in tests implements the same.
export interface RazorpayClient {
  createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<{ id: string; amount: number; currency: string }>;
  fetchPayment(paymentId: string): Promise<{ id: string; amount: number; currency: string; status: string; order_id: string }>;
  fetchOrderPayments(orderId: string): Promise<Array<{ id: string; amount: number; status: string; order_id: string }>>;
  refundPayment(paymentId: string, idempotencyKey: string, amountPaise?: number): Promise<{ id: string; status: string }>;
}

// The real client, used in production. Only server code may build this.
export function realRazorpayClient(): RazorpayClient {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error('Razorpay keys are not configured');
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const call = async (method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    };
    // Only send X-Refund-Idempotency on refund endpoints
    if (path.startsWith('/payments/') && path.includes('/refund')) {
      headers['X-Refund-Idempotency'] = (body as { idempotencyKey?: string } | undefined)?.idempotencyKey ?? '';
    }
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`Razorpay ${method} ${path} failed: ${res.status}`);
    return res.json();
  };

  return {
    createOrder: (amountPaise, receipt, notes) =>
      call('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes, auto_capture: true }),
    fetchPayment: (paymentId) => call('GET', `/payments/${paymentId}`),
    fetchOrderPayments: (orderId) =>
      call('GET', `/orders/${orderId}/payments`).then((d: { items?: unknown[] }) => (d.items ?? []) as Array<{ id: string; amount: number; status: string; order_id: string }>),
    refundPayment: (paymentId, idempotencyKey, amountPaise) =>
      call('POST', `/payments/${paymentId}/refund`, { idempotencyKey, ...(amountPaise ? { amount: amountPaise } : {}) }),
  };
}

/**
 * Verifies the browser-side Razorpay signature.
 * The signature from Checkout is HMAC-SHA256(order_id|payment_id) with the key secret.
 */
export function verifyBrowserSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Verifies the webhook signature against the raw request body.
 * The signature header is X-Razorpay-Signature; the HMAC key is the webhook secret.
 */
export function verifyWebhookSignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * A payment is good only when Razorpay says captured and its order id and
 * amount match what we expect. Both confirm paths (browser and webhook) use this.
 */
export function paymentIsGood(
  payment: { id: string; amount: number; status: string; order_id: string },
  expectedOrderId: string,
  expectedAmountPaise: number
): boolean {
  return payment.status === 'captured'
    && payment.order_id === expectedOrderId
    && payment.amount === expectedAmountPaise;
}
