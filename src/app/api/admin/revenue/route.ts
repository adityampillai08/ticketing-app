import { NextResponse } from 'next/server';
import { verifyRole } from '@/lib/auth';

export async function GET(request: Request) {
  const { success, role, redirect } = await verifyRole('admin');

  if (!success) {
    // Use absolute URL for redirect
    return NextResponse.redirect(new URL('http://localhost:3000/login', request.url));
  }

  return NextResponse.json({
    message: 'Admin dashboard data',
    userRole: role
  });
}