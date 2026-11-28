import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { validateSentences, critical, replies, validateMessageId } from '../functions/shared/validation.mjs';
// Test the actual callable handlers with an in-memory Database adapter.
// Firebase SDK behavior and security rules require a separate emulator run.
async function harness() {
  const data = {};
  const snapshot = value => ({ val: () => structuredClone(value ?? null), forEach(fn) { Object.entries(value ?? {}).forEach(([key, child]) => fn({ key, val: () => child })); } });
  function reference(path = '') {
    const keys = path.split('/').filter(Boolean);
    function read() { return keys.reduce((value, key) => value?.[key], data) ?? null; }
    function write(value) {
      let parent = data;
      for (const key of keys.slice(0,-1)) parent = parent[key] ??= {};
      if (value === null) delete parent[keys.at(-1)];
      else parent[keys.at(-1)] = structuredClone(value);
    }
    return {
      get: async () => snapshot(read()), set: async value => write(value), remove: async () => write(null),
      child: key => reference(`${path}/${key}`),
      update: async changes => { for (const [key,value] of Object.entries(changes)) reference(`${path}/${key}`).set(value); },
      transaction: async fn => { const value=fn(structuredClone(read())); if (value === undefined) return { committed: false, snapshot: snapshot(read()) }; write(value); return { committed: true, snapshot: snapshot(value) }; }
    };
  }
  const responses=[];
  class FakeOpenAI { constructor() { this.chat={ completions: { create: async () => ({ choices: [{ message: { content: JSON.stringify({ sentences: responses.shift() ?? ['Hello.'] }) } }] }) } }; } }
  class HttpsError extends Error { constructor(code,message) { super(message); this.code=code; } }
  const context=vm.createContext({ getDatabase: () => ({ ref: reference }), onCall: (_,handler) => handler, onSchedule: (_,handler) => handler, defineSecret: () => ({ value: () => 'test' }), defineString: (_,options) => ({ value: () => options.default }), randomBytes, createHash, OpenAI: FakeOpenAI, HttpsError, validateSentences, critical, replies, validateMessageId, console });
  let code=await fs.readFile(new URL('../functions/src/index.js',import.meta.url),'utf8');
  code=code.replace(/^import .*;\n/gm,'').replace('initializeApp();','').replaceAll('export const ', 'const ');
  code+='\nglobalThis.handlers = {createSession,joinSession,processMessage,releaseMessage,confirmMessage,endSession};';
  new vm.Script(code).runInContext(context);
  const handlers=context.handlers;
  const request=(uid,input) => ({ auth: uid ? { uid } : null, data: input });
  const created=await handlers.createSession(request('staff',{ language:'en' }));
  const sid=created.sid;
  await handlers.joinSession(request('customer',{...created,language:'en'}));
  return { data, handlers, request, sid, responses, created };
}
test('only the paired participants can access a conversation', async () => {
  const h=await harness();
  await assert.rejects(h.handlers.processMessage(h.request('outsider',{sid:h.sid,id:'m1',text:'Hello'})),{code:'permission-denied'});
  await assert.rejects(h.handlers.joinSession(h.request('another',{...h.created,language:'hi'})),{code:'permission-denied'});
});
test('staff preparations remain private until release and release deduplicates', async () => {
  const h=await harness(); h.responses.push(['Pay ₹250.']);
  const request=h.request('staff',{sid:h.sid,id:'staff-1',text:'Pay ₹250.'});
  await h.handlers.processMessage(request);
  assert.equal(h.data.sessions[h.sid].messages,undefined);
  await h.handlers.releaseMessage(request); await h.handlers.releaseMessage(request);
  assert.equal(Object.keys(h.data.sessions[h.sid].messages).length,1);
  assert.equal(h.data.sessions[h.sid].sequence,1);
});
test('ready customer jobs recover publication after an interrupted request', async () => {
  const h=await harness(); const request=h.request('customer',{sid:h.sid,id:'reply-1',text:'Quick reply',action:'yes'});
  await h.handlers.processMessage(request);
  delete h.data.sessions[h.sid].messages['reply-1'];
  await h.handlers.processMessage(request);
  assert.equal(h.data.sessions[h.sid].messages['reply-1'].sentences[0],'Yes');
});
test('invalid numeric rewrites never reach the customer', async () => {
  const h=await harness();h.responses.push(['Take 50 mg.']);
  await assert.rejects(h.handlers.processMessage(h.request('staff',{sid:h.sid,id:'dose',text:'Take 500 mg.'})),{code:'failed-precondition'});
  assert.equal(h.data.sessions[h.sid].messages,undefined);
});
test('confirmation requires the customer and the exact message ID', async () => {
  const h=await harness();h.responses.push(['Pay ₹250.']);
  await h.handlers.processMessage(h.request('staff',{sid:h.sid,id:'amount',text:'Pay ₹250.'}));
  await h.handlers.releaseMessage(h.request('staff',{sid:h.sid,id:'amount'}));
  await assert.rejects(h.handlers.confirmMessage(h.request('staff',{sid:h.sid,id:'amount'})),{code:'permission-denied'});
  await h.handlers.confirmMessage(h.request('customer',{sid:h.sid,id:'amount'}));
  assert.equal(h.data.sessions[h.sid].confirmations.amount.uid,'customer');
});
test('summary retains critical instructions even when selection omits them', async () => {
  const h=await harness();h.responses.push(['Pay ₹250.']);
  await h.handlers.processMessage(h.request('staff',{sid:h.sid,id:'amount',text:'Pay ₹250.'}));
  await h.handlers.releaseMessage(h.request('staff',{sid:h.sid,id:'amount'}));
  h.responses.push([]);
  const summary=await h.handlers.endSession(h.request('customer',{sid:h.sid}));
  assert.equal(summary.sentences[0],'Pay ₹250.'); assert.equal(summary.unconfirmed[0],'amount');
  assert.equal(h.data.sessions[h.sid].state,'ended');
  await assert.rejects(h.handlers.processMessage(h.request('staff',{sid:h.sid,id:'late',text:'Late'})),{code:'failed-precondition'});
});
