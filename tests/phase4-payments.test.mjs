import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const load = (f) => parseEnv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const env = load('.env.test.local');
const main = load('.env.local');
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).host === new URL(main.NEXT_PUBLIC_SUPABASE_URL).host) {
  console.error('Refusing: test and main are the same project');
  process.exit(1);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const BASE = 'http://localhost:3000';
const EVENT_ID = '00000000-0000-0000-0000-000000000001';

// UUID v4 generator
function generateUUID() {
  const chars = '0123456789abcdef';
  let uuid = '';
  for (let i = 0; i < 32; i++) {
    uuid += chars.charAt(Math.random() * 16);
  }
  return uuid.substr(0, 8) + '-' + uuid.substr(8, 4) + '-4' + uuid.substr(12, 3) + '-' + uuid.substr(16, 4) + '-' + uuid.substr(20, 12);
}

let adminId, studentId;

