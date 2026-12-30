import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const load = (f) => parseEnv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const env = load('.env.test.local');
if (env.NEXT_PUBLIC_SUPABASE_URL === load('.env.local').NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error('Refusing: test and main are the same project');
}
const BASE = 'http://localhost:3000';

async function login(who) {
  const fields = who === 'student' ? { who }
    : { email: env[`DEMO_${who}_EMAIL`], password: env[`DEMO_${who}_PASS`] };
  const res = await fetch(`${BASE}/api/demo/login`,
    { method: 'POST', body: new URLSearchParams(fields), redirect: 'manual' });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.ok(cookie, `login failed: ${who}`);
  return cookie;
}

const call = (cookie) => fetch(`${BASE}/api/admin/demo`, {
  method: 'POST', headers: cookie ? { Cookie: cookie } : {},
  body: JSON.stringify({ action: 'normal' }), redirect: 'manual',
});

test('only an admin can use the demo API', async () => {
  assert.equal((await call()).status, 403);
  assert.equal((await call(await login('student'))).status, 403);
  assert.equal((await call(await login('VOLUNTEER'))).status, 403);
  assert.equal((await call(await login('ADMIN'))).status, 200);
});
