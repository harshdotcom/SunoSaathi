import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createStore } from './store.mjs';
import { createLlm } from './llm.mjs';
import { createHandlers, HttpsError } from './handlers.mjs';

const STATUS = { unauthenticated: 401, 'permission-denied': 403, 'invalid-argument': 400, 'failed-precondition': 400, 'already-exists': 409, unavailable: 503 };
const SESSION_PATH = /^sessions\/([a-f0-9]{32})(?:\/[A-Za-z0-9_/-]*)?$/;
const PRESENCE_PATH = /^sessions\/([a-f0-9]{32})\/presence\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})$/;
const clean = p => String(p ?? '').split('/').filter(Boolean).join('/');

export function createApp({ dataFile, generate = createLlm() } = {}) {
  const store = createStore(dataFile);
  const { handlers, purgeExpiredSessions } = createHandlers({ db: store, generate });
  const clients = new Map();   // cid -> { res, uid, subs: Map(sub -> path), lastSent: Map(sub -> json), disconnect: Set(path) }

  /** Mirrors database.rules.json: participants of an unexpired session may read it. */
  function canRead(uid, p) {
    const match = SESSION_PATH.exec(p);
    if (!match) return false;
    const session = store.read(`sessions/${match[1]}`);
    return Boolean(session && session.expiresAt > Date.now() && (session.staffUid === uid || session.customerUid === uid));
  }
  function push(client, sub, p) {
    if (!canRead(client.uid, p)) {
      client.lastSent.delete(sub);
      if (!client.denied.has(sub)) {
        client.denied.add(sub);
        client.res.write(`event: denied\ndata: ${JSON.stringify({ sub })}\n\n`);
      }
      return;
    }
    client.denied.delete(sub);
    const json = JSON.stringify(store.read(p));
    if (client.lastSent.get(sub) === json) return;
    client.lastSent.set(sub, json);
    client.res.write(`event: value\ndata: ${JSON.stringify({ sub, json })}\n\n`);
  }
  store.onChange(changed => {
    const c = clean(changed);
    for (const client of clients.values()) {
      for (const [sub, p] of client.subs) if (p.startsWith(c) || c.startsWith(p)) push(client, sub, p);
    }
  });
  function dropPresence(client) {
    for (const p of client.disconnect) void store.ref(p).remove();
    client.disconnect.clear();
  }

  async function readBody(req) {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 100_000) throw new HttpsError('invalid-argument', 'Request too large.');
    }
    try { return body ? JSON.parse(body) : {}; } catch { throw new HttpsError('invalid-argument', 'Invalid JSON.'); }
  }
  const send = (res, status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(payload));
  };
  const uidOf = req => {
    const uid = req.headers['x-uid'];
    return typeof uid === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(uid) ? uid : null;
  };
  const ownClient = (req, cid) => {
    const client = clients.get(cid);
    if (!client || client.uid !== uidOf(req)) throw new HttpsError('permission-denied', 'Stream not found.');
    return client;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    try {
      if (req.method === 'GET' && url.pathname === '/api/stream') {
        const uid = url.searchParams.get('uid');
        const cid = url.searchParams.get('cid');
        if (!/^[A-Za-z0-9-]{8,64}$/.test(uid ?? '') || !/^[A-Za-z0-9-]{8,64}$/.test(cid ?? '')) return send(res, 400, { error: { message: 'Bad stream request.' } });
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        res.write(': connected\n\n');
        const previous = clients.get(cid);
        const client = { res, uid, subs: previous?.subs ?? new Map(), lastSent: new Map(), denied: new Set(), disconnect: previous?.disconnect ?? new Set() };
        clients.set(cid, client);
        previous?.res.end();
        const beat = setInterval(() => res.write(': ping\n\n'), 15000);
        res.write(`event: ready\ndata: {}\n\n`);
        req.on('close', () => {
          clearInterval(beat);
          if (clients.get(cid) === client) { clients.delete(cid); dropPresence(client); }
        });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/subscribe') {
        const { cid, sub, path: p } = await readBody(req);
        const client = ownClient(req, cid);
        const target = clean(p);
        if (typeof sub !== 'string' || !SESSION_PATH.test(target)) throw new HttpsError('invalid-argument', 'Invalid path.');
        client.subs.set(sub, target);
        client.lastSent.delete(sub);
        push(client, sub, target);
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/unsubscribe') {
        const { cid, sub } = await readBody(req);
        const client = clients.get(cid);
        if (client && client.uid === uidOf(req)) { client.subs.delete(sub); client.lastSent.delete(sub); }
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/presence') {
        const { cid, op, path: p } = await readBody(req);
        const client = ownClient(req, cid);
        const target = clean(p);
        const match = PRESENCE_PATH.exec(target);
        if (!match || match[2] !== client.uid) throw new HttpsError('permission-denied', 'Not allowed.');
        const session = store.read(`sessions/${match[1]}`);
        if (!session || (session.staffUid !== client.uid && session.customerUid !== client.uid)) throw new HttpsError('permission-denied', 'Not allowed.');
        if (op === 'set') await store.ref(target).set(true);
        else if (op === 'remove') { client.disconnect.delete(target); await store.ref(target).remove(); }
        else if (op === 'disconnect') client.disconnect.add(target);
        else throw new HttpsError('invalid-argument', 'Unknown operation.');
        return send(res, 200, { ok: true });
      }
      const call = req.method === 'POST' && /^\/api\/call\/(\w+)$/.exec(url.pathname);
      if (call) {
        const handler = Object.hasOwn(handlers, call[1]) ? handlers[call[1]] : null;
        if (!handler) throw new HttpsError('invalid-argument', 'Unknown function.');
        const uid = uidOf(req);
        const body = await readBody(req);
        const result = await handler({ auth: uid ? { uid } : null, data: body.data ?? {} });
        return send(res, 200, { result });
      }
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, mode: generate.mode });
      send(res, 404, { error: { code: 'not-found', message: 'Not found.' } });
    } catch (error) {
      const code = error instanceof HttpsError ? error.code : 'internal';
      if (code === 'internal') console.error(error);
      send(res, STATUS[code] ?? 500, { error: { code, message: code === 'internal' ? 'Something went wrong. Please try again.' : error.message } });
    }
  });
  const purge = setInterval(() => void purgeExpiredSessions(), 3600_000);
  purge.unref();
  server.on('close', () => clearInterval(purge));
  return { server, store, generate };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(path.resolve(import.meta.dirname, '../.env.local')); } catch { /* optional */ }
  const { server, generate } = createApp({ dataFile: process.env.DATA_FILE || path.resolve(import.meta.dirname, 'data.json') });
  const port = Number(process.env.PORT || 8787);
  server.listen(port, '0.0.0.0', () => console.log(`SunoSaathi local backend on :${port}\nLanguage model: ${generate.mode}`));
}
