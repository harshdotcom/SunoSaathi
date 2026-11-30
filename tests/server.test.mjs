import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/index.mjs';

const { server } = createApp({ generate: Object.assign(async (task, _i, input, limit = 8) => task === 'summary' ? Object.keys(input) : [String(input)], { mode: 'test' }) });
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const staff = 'staff-uid-0001', customer = 'customer-uid-1', outsider = 'outsider-uid-1';
const call = async (uid, name, data) => {
  const r = await fetch(`${base}/api/call/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uid': uid }, body: JSON.stringify({ data }) });
  return { status: r.status, body: await r.json() };
};
async function events(uid, cid) {
  const r = await fetch(`${base}/api/stream?cid=${cid}&uid=${uid}`);
  const reader = r.body.getReader(); const out = []; let buf = '';
  (async () => { for (;;) { const { value, done } = await reader.read(); if (done) return; buf += Buffer.from(value).toString(); } })().catch(() => {});
  return { reader, text: () => buf, out };
}
const post = (uid, url, body) => fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uid': uid }, body: JSON.stringify(body) });
const wait = ms => new Promise(r => setTimeout(r, ms));

test('full conversation flow over HTTP', async () => {
  assert.equal((await call(null, 'createSession', {})).status, 401);
  const { body: { result: created } } = await call(staff, 'createSession', { language: 'en' });
  const { sid, invite } = created;
  assert.equal((await call(outsider, 'joinSession', { sid, invite: 'bad' })).status, 403);
  assert.equal((await call(customer, 'joinSession', { sid, invite, language: 'hi' })).status, 200);
  assert.equal((await call(outsider, 'processMessage', { sid, id: 'x1', text: 'Hi' })).status, 403);
  assert.equal((await call(staff, 'processMessage', { sid, id: 'm1', text: 'Take 2 tablets.' })).status, 200);
  assert.equal((await call(staff, 'releaseMessage', { sid, id: 'm1' })).status, 200);
  assert.equal((await call(customer, 'confirmMessage', { sid, id: 'm1' })).status, 200);
  assert.equal((await call(customer, 'processMessage', { sid, id: 'r1', text: 'Quick reply', action: 'yes' })).status, 200);
  const end = await call(staff, 'endSession', { sid });
  assert.deepEqual(end.body.result.sentences, ['Take 2 tablets.']);
  assert.deepEqual(end.body.result.unconfirmed, []);
});

test('realtime stream enforces participant access and delivers updates', async () => {
  const { body: { result: { sid, invite } } } = await call(staff, 'createSession', { language: 'en' });
  const s = await events(staff, 'cid-staff-0001'), o = await events(outsider, 'cid-outsider-1');
  await wait(100);
  await post(staff, '/api/subscribe', { cid: 'cid-staff-0001', sub: 'a', path: `sessions/${sid}` });
  await post(outsider, '/api/subscribe', { cid: 'cid-outsider-1', sub: 'b', path: `sessions/${sid}` });
  await wait(100);
  assert.match(s.text(), /event: value/);
  assert.match(o.text(), /event: denied/);
  assert.doesNotMatch(o.text(), /staffUid/);
  assert.equal((await post(staff, '/api/subscribe', { cid: 'cid-outsider-1', sub: 'c', path: `sessions/${sid}` })).status, 403);
  await call(customer, 'joinSession', { sid, invite, language: 'en' });
  await wait(100);
  assert.match(s.text(), /customerUid/);
  // presence: written for self only, removed when the stream closes
  const mine = `sessions/${sid}/presence/${staff}/k1`;
  assert.equal((await post(staff, '/api/presence', { cid: 'cid-staff-0001', op: 'set', path: mine })).status, 200);
  assert.equal((await post(staff, '/api/presence', { cid: 'cid-staff-0001', op: 'disconnect', path: mine })).status, 200);
  assert.equal((await post(staff, '/api/presence', { cid: 'cid-staff-0001', op: 'set', path: `sessions/${sid}/presence/${customer}/k1` })).status, 403);
  await wait(50);
  assert.match(s.text(), /presence/);
  await s.reader.cancel(); await wait(100);
  const { body: { result } } = await call(customer, 'endSession', { sid });
  assert.ok(result);
  await o.reader.cancel();
});
after(() => { server.closeAllConnections?.(); server.close(); });
