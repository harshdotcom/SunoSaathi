// Minimal Firebase-Realtime-Database-shaped client over the local server's SSE stream.
import { uid } from './api';
type Ref = { path: string };
type Query = { path: string; order?: string; limit?: number };
type Snap = { val: () => any };
type Listener = { sub: string; path: string; query?: Query; cb: (s: Snap) => void; err?: (e: Error) => void };
const clean = (p: string) => p.split('/').filter(Boolean).join('/');
const listeners = new Map<string, Listener>();
const connectedCallbacks = new Set<(s: Snap) => void>();
let source: EventSource | null = null;
let connected = false;
const cid = crypto.randomUUID();
const headers = () => ({ 'content-type': 'application/json', 'x-uid': uid() });
const post = (url: string, body: object) => fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) }).then(r => {
  if (!r.ok) throw new Error('request failed');
});
function emitConnected() {
  connectedCallbacks.forEach(cb => cb({ val: () => connected }));
}
function shape(value: any, query?: Query) {
  if (!query || !value || typeof value !== 'object') return value;
  let entries = Object.entries(value);
  if (query.order) entries = entries.sort((a: any, b: any) => (a[1]?.[query.order!] ?? 0) - (b[1]?.[query.order!] ?? 0));
  if (query.limit) entries = entries.slice(-query.limit);
  return Object.fromEntries(entries);
}
function connect() {
  if (source) return;
  source = new EventSource(`/api/stream?cid=${cid}&uid=${uid()}`);
  source.addEventListener('ready', () => {
    connected = true;
    listeners.forEach(l => void post('/api/subscribe', { cid, sub: l.sub, path: l.path }).catch(() => {}));
    emitConnected();
  });
  source.addEventListener('value', (event: MessageEvent) => {
    const { sub, json } = JSON.parse(event.data);
    const l = listeners.get(sub);
    if (l) l.cb({ val: () => shape(JSON.parse(json), l.query) });
  });
  source.addEventListener('denied', (event: MessageEvent) => {
    const l = listeners.get(JSON.parse(event.data).sub);
    l?.err?.(new Error('permission_denied'));
  });
  source.onerror = () => {
    if (connected) {
      connected = false;
      emitConnected();
    }
  };
}
export const ref = (_db: unknown, path = ''): Ref => ({ path: clean(path) });
export const query = (r: Ref, ...parts: Partial<Query>[]): Query => Object.assign({ path: r.path }, ...parts);
export const orderByChild = (order: string) => ({ order });
export const limitToLast = (limit: number) => ({ limit });
export function onValue(target: Ref | Query, cb: (s: Snap) => void, err?: (e: Error) => void) {
  if ((target as Ref).path === '.info/connected') {
    connectedCallbacks.add(cb);
    connect();
    cb({ val: () => connected });
    return () => connectedCallbacks.delete(cb);
  }
  const sub = crypto.randomUUID();
  const q = target as Query;
  listeners.set(sub, { sub, path: q.path, query: q.order || q.limit ? q : undefined, cb, err });
  connect();
  if (connected) void post('/api/subscribe', { cid, sub, path: q.path }).catch(() => {});
  return () => {
    listeners.delete(sub);
    void post('/api/unsubscribe', { cid, sub }).catch(() => {});
  };
}
export function push(parent: Ref): Ref {
  return { path: `${parent.path}/${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}` };
}
export const set = (r: Ref, _value: unknown) => post('/api/presence', { cid, op: 'set', path: r.path });
export const remove = (r: Ref) => post('/api/presence', { cid, op: 'remove', path: r.path });
export const onDisconnect = (r: Ref) => ({ remove: () => post('/api/presence', { cid, op: 'disconnect', path: r.path }) });
