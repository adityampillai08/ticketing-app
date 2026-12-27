import { NextResponse } from 'next/server';
import { getUserAndRole } from '@/lib/supabase-server';

export async function GET() {
  const { user, role } = await getUserAndRole();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (role !== 'admin') {
    return NextResponse.json({ error: 'Role required: admin' }, { status: 403 });
  }

  return NextResponse.json({
    message: 'Admin dashboard data',
    userRole: role
  });
}