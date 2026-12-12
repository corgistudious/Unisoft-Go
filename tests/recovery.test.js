import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, client, registerUser, makeStaff } from './helpers.js';

async function setup() {
  const env = makeEnv();
  const player = await registerUser(env);
  await player.c.post('account/secondary-password', { secondary_password: 'Second4ry!pw', confirm_password: 'Second4ry!pw' });
  const admin = await makeStaff(env, 'admin');
  return { env, player, admin };
}

const issue = (admin, id) => admin.c.post(`admin/recovery/${id}/issue-code`, { ownership_verified: true, note: 'Verified via extra evidence in Fanpage chat' });

test('recovery request: identical response for existing/unknown users; no submitted values stored', async () => {
  const { env, player } = await setup();
  const a = await client(env).post('recovery/request', { username: player.username, method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  const b = await client(env).post('recovery/request', { username: 'ghost_user', method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  assert.deepEqual(Object.keys(a.data).sort(), Object.keys(b.data).sort());
  assert.match(a.data.request_id, /^RR-[A-Z2-9]{8}$/);
  const rows = (await env.DB.prepare('SELECT * FROM recovery_requests').all()).results;
  assert.deepEqual(rows.map((r) => r.verification).sort(), ['matched', 'no_account']);
  assert.ok(!JSON.stringify(rows).includes('Second4ry'));
});

test('recovery by creation date records match/mismatch', async () => {
  const { env, player } = await setup();
  const date = player.user.created_at.slice(0, 10);
  await client(env).post('recovery/request', { username: player.username, method: 'creation_date', creation_date: date });
  await client(env).post('recovery/request', { username: player.username, method: 'creation_date', creation_date: '1999-01-01' });
  const rows = (await env.DB.prepare('SELECT verification FROM recovery_requests ORDER BY rowid').all()).results;
  assert.deepEqual(rows.map((r) => r.verification), ['matched', 'not_matched']);
});

test('only Admin/Owner can issue codes; Support can only request more info', async () => {
  const { env, player, admin } = await setup();
  const support = await makeStaff(env, 'support');
  const { data } = await client(env).post('recovery/request', { username: player.username, method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  assert.equal((await issue(support, data.request_id)).status, 403);
  assert.equal((await support.c.post(`admin/recovery/${data.request_id}/status`, { status: 'rejected' })).status, 400);
  assert.equal((await support.c.post(`admin/recovery/${data.request_id}/status`, { status: 'needs_info', note: 'Please send more proof' })).status, 200);
  assert.equal((await player.c.get('admin/recovery')).status, 403);
  assert.equal((await client(env).get('admin/recovery')).status, 401);
  // Admin must explicitly attest ownership verification and leave a note.
  assert.equal((await admin.c.post(`admin/recovery/${data.request_id}/issue-code`, { note: 'x' })).data.error, 'ownership_confirmation_required');
  const ok = await issue(admin, data.request_id);
  assert.equal(ok.status, 200);
  assert.match(ok.data.code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  const stored = await env.DB.prepare('SELECT code_hash FROM recovery_codes').first();
  assert.ok(!stored.code_hash.includes(ok.data.code.replace('-', '')));
});

test('code for unknown-account requests cannot be issued', async () => {
  const { env, admin } = await setup();
  const { data } = await client(env).post('recovery/request', { username: 'ghost', method: 'creation_date', creation_date: '2026-01-01' });
  assert.equal((await issue(admin, data.request_id)).data.error, 'request_has_no_account');
});

test('full recovery: new password works, sessions revoked, code single-use', async () => {
  const { env, player, admin } = await setup();
  const { data } = await client(env).post('recovery/request', { username: player.username, method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  const { data: code } = await issue(admin, data.request_id);
  const anon = client(env);
  const body = { request_id: data.request_id, code: code.code.toLowerCase(), new_password: 'Recovered99pw', confirm_password: 'Recovered99pw' };
  const ok = await anon.post('recovery/complete', body);
  assert.equal(ok.status, 200);
  assert.equal((await player.c.get('auth/me')).data.user, null, 'old sessions revoked');
  assert.equal((await client(env).post('auth/login', { username: player.username, password: player.password })).status, 401);
  assert.equal((await client(env).post('auth/login', { username: player.username, password: 'Recovered99pw' })).status, 200);
  // Replay is refused.
  const replay = await client(env).post('recovery/complete', { ...body, new_password: 'Another123pw', confirm_password: 'Another123pw' });
  assert.equal(replay.data.error, 'invalid_or_expired_code');
  // Secondary password is kept.
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM secondary_passwords').first()).n, 1);
  const req = await env.DB.prepare('SELECT status FROM recovery_requests WHERE id = ?').bind(data.request_id).first();
  assert.equal(req.status, 'completed');
});

test('recovery code expires after 10 minutes', async () => {
  const { env, player, admin } = await setup();
  const { data } = await client(env).post('recovery/request', { username: player.username, method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  const { data: code } = await issue(admin, data.request_id);
  const exp = await env.DB.prepare('SELECT created_at, expires_at FROM recovery_codes').first();
  assert.equal(Date.parse(exp.expires_at) - Date.parse(exp.created_at), 10 * 60 * 1000);
  await env.DB.prepare('UPDATE recovery_codes SET expires_at = ?').bind(new Date(Date.now() - 1).toISOString()).run();
  const r = await client(env).post('recovery/complete', { request_id: data.request_id, code: code.code, new_password: 'Recovered99pw', confirm_password: 'Recovered99pw' });
  assert.equal(r.data.error, 'invalid_or_expired_code');
});

test('recovery code is invalidated after 5 wrong attempts and on reissue', async () => {
  const { env, player, admin } = await setup();
  const { data } = await client(env).post('recovery/request', { username: player.username, method: 'secondary_password', secondary_password: 'Second4ry!pw' });
  const first = (await issue(admin, data.request_id)).data.code;
  // Reissuing invalidates the first code.
  const second = (await issue(admin, data.request_id)).data.code;
  const bodyFor = (code) => ({ request_id: data.request_id, code, new_password: 'Recovered99pw', confirm_password: 'Recovered99pw' });
  assert.equal((await client(env).post('recovery/complete', bodyFor(first))).data.error, 'invalid_or_expired_code');
  for (let i = 0; i < 4; i++) await client(env).post('recovery/complete', bodyFor('WRONG-CODES'));
  assert.equal((await client(env).post('recovery/complete', bodyFor(second))).data.error, 'invalid_or_expired_code', 'locked after 5 failures');
});

test('staff cannot approve their own recovery request', async () => {
  const { env, admin } = await setup();
  const { data } = await client(env).post('recovery/request', { username: admin.username, method: 'creation_date', creation_date: '2026-01-01' });
  assert.equal((await issue(admin, data.request_id)).data.error, 'cannot_self_approve');
});
