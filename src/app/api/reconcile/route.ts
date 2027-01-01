import { NextResponse } from 'next/server';
import { getUserAndRole, serviceClient } from '@/lib/supabase-server';
import { realRazorpayClient } from '@/lib/razorpay';
import { reconcile } from '@/lib/payments';

// For an admin, or a scheduled job that sends the secret
export async function POST(request: Request) {
  const secret = process.env.RECONCILE_SECRET;
  const bySecret = !!secret && request.headers.get('authorization') === `Bearer ${secret}`;
  if (!bySecret && (await getUserAndRole()).role !== 'admin') {
    return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  }
  try {
    return NextResponse.json(await reconcile(serviceClient(), realRazorpayClient()));
  } catch (e) {
    console.error('Reconcile failed:', e);
    return NextResponse.json({ error: 'Reconcile failed' }, { status: 500 });
  }
}
