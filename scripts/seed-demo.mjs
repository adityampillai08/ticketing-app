// Seed script for demo accounts: student, volunteer, admin
// Reads emails and passwords from environment variables

import { createClient } from '@supabase/supabase-js';
import { parseEnv } from 'util';
import * as fs from 'fs';
import * as path from 'path';

// Check if running against test or main depending on env passed
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  console.error('Run with: node --env-file=.env.test.local scripts/seed-demo.mjs (or .env.local)');
  process.exit(1);
}

const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const DEMO_STUDENT_EMAIL = process.env.DEMO_STUDENT_EMAIL || 'student@demo.local';
const DEMO_STUDENT_PASS = process.env.DEMO_STUDENT_PASS;
const DEMO_VOLUNTEER_EMAIL = process.env.DEMO_VOLUNTEER_EMAIL || 'volunteer@demo.local';
const DEMO_VOLUNTEER_PASS = process.env.DEMO_VOLUNTEER_PASS;
const DEMO_ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL || 'admin@demo.local';
const DEMO_ADMIN_PASS = process.env.DEMO_ADMIN_PASS;

if (!DEMO_STUDENT_PASS || !DEMO_VOLUNTEER_PASS || !DEMO_ADMIN_PASS) {
  console.error('❌ Demo passwords (DEMO_STUDENT_PASS, DEMO_VOLUNTEER_PASS, DEMO_ADMIN_PASS) must be set in env.');
  process.exit(1);
}

async function seedDemoAccounts() {
  console.log('🌱 Seeding demo accounts and staff roles for:', SUPABASE_URL);

  // 1. Insert staff emails into staff_emails table first
  console.log('Adding staff emails to staff_emails table...');
  const { error: staffError } = await supa.from('staff_emails').upsert([
    { email: DEMO_VOLUNTEER_EMAIL.toLowerCase(), role: 'volunteer' },
    { email: DEMO_ADMIN_EMAIL.toLowerCase(), role: 'admin' }
  ], { onConflict: 'email' });

  if (staffError) {
    console.error('❌ Error seeding staff_emails:', staffError.message);
    process.exit(1);
  }
  console.log('✅ Staff emails seeded successfully.');

  // 2. Create or update demo users in Supabase Auth
  const demoUsers = [
    { email: DEMO_STUDENT_EMAIL, password: DEMO_STUDENT_PASS, role: 'attendee' },
    { email: DEMO_VOLUNTEER_EMAIL, password: DEMO_VOLUNTEER_PASS, role: 'volunteer' },
    { email: DEMO_ADMIN_EMAIL, password: DEMO_ADMIN_PASS, role: 'admin' }
  ];

  for (const u of demoUsers) {
    console.log(`Processing demo user: ${u.email} (${u.role})...`);

    // Check if user already exists
    const { data: listData } = await supa.auth.admin.listUsers();
    const existing = listData?.users?.find(usr => usr.email === u.email);

    let userId;
    if (existing) {
      userId = existing.id;
      // Update password
      await supa.auth.admin.updateUserById(userId, { password: u.password, email_confirm: true });
      console.log(`  Updated existing user ${u.email}`);
    } else {
      const { data, error } = await supa.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true
      });
      if (error) {
        console.error(`  ❌ Error creating ${u.email}:`, error.message);
        continue;
      }
      userId = data.user.id;
      console.log(`  Created new user ${u.email}`);
    }

    // Ensure profile and role are synced
    await supa.from('profiles').upsert({
      id: userId,
      email: u.email.toLowerCase(),
      role: u.role
    }, { onConflict: 'id' });
  }

  console.log('✅ Demo accounts seeded successfully!');
}

seedDemoAccounts();
