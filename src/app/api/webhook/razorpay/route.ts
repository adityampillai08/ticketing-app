import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supabase-server';
import { realRazorpayClient, verifyWebhookSignature } from '@/lib/razorpay';
import { handleEvent, processRefunds } from '@/lib/payments';

// Called by Razorpay, so there is no login. The signature is the proof.
export async function POST(request: Request) {
  const reply = (status: number, body: object) => NextResponse.json(body, { status });
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return reply(500, { error: 'not configured' });

  const raw = await request.text();
  const signature = request.headers.get('x-razorpay-signature') ?? '';
  if (!verifyWebhookSignature(raw, signature, secret)) return reply(400, { error: 'bad signature' });

  const eventId = request.headers.get('x-razorpay-event-id');
  if (!eventId) return reply(400, { error: 'no event id' });

  const db = serviceClient();
  const body = JSON.parse(raw);
  const { data: seen } = await db.from('webhook_events')
    .select('processed_at').eq('event_id', eventId).maybeSingle();
  if (seen?.processed_at) return reply(200, { duplicate: true });

  try {
    const saved = await db.from('webhook_events')
      .upsert({ event_id: eventId, type: body.event, payload: body });
    if (saved.error) throw new Error(saved.error.message);
    await handleEvent(db, body);
    const done = await db.from('webhook_events')
      .update({ processed_at: new Date().toISOString() }).eq('event_id', eventId);
    if (done.error) throw new Error(done.error.message);
  } catch (e) {
    console.error('Webhook failed:', e);
    return reply(500, { error: 'try again' }); // Razorpay retries
  }

  // A refund problem must not undo a processed event
  try { await processRefunds(db, realRazorpayClient()); } catch (e) { console.error(e); }
  return reply(200, { ok: true });
}
