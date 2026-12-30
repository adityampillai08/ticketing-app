import { NextResponse } from 'next/server';
import { getUserAndRole, serviceClient } from '@/lib/supabase-server';

const ACTIONS: Record<string, [string, object?]> = {
  fill: ['fill_seats'],
  short: ['set_hold', { p_seconds: 60 }],
  normal: ['set_hold', { p_seconds: 300 }],
  reset: ['reset_demo_data'],
};

export async function POST(request: Request) {
  const { role } = await getUserAndRole();
  if (role !== 'admin' || process.env.DEMO_MODE !== 'true') {
    return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  }
  const { action } = await request.json().catch(() => ({}));
  if (!Object.hasOwn(ACTIONS, action)) {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  const [name, args] = ACTIONS[action];
  const { data, error } = await serviceClient().rpc(name, args);
  if (error) {
    console.error(name, error.message);
    return NextResponse.json({ error: 'Demo tool failed' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, result: data });
}
