import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewDelivery } from './review.mjs';
const flush = async () => { for (let i=0;i<8;i++) await Promise.resolve(); };
function setup(prepare = async () => {}) {
  let tick, sent=0, errors=0;
  const controller = reviewDelivery({ prepare, release: async () => { sent++; }, onReview() {}, onPublishing() {}, onSuccess() {}, onError() { errors++; }, clock: { setInterval(fn) { tick=fn; return 1; }, clearInterval() {} } });
  return { controller, tick: () => tick(), sent: () => sent, errors: () => errors };
}
test('does not publish before three seconds and publishes once', async () => {
  const state = setup(); await flush(); state.tick(); state.tick(); assert.equal(state.sent(),0);
  state.tick(); await flush(); assert.equal(state.sent(),1); state.tick(); await flush(); assert.equal(state.sent(),1);
});
test('editing prevents a late preparation from publishing', async () => {
  let finish; const state=setup(() => new Promise(resolve => { finish=resolve; }));
  await flush(); state.tick(); assert.equal(state.controller.cancel(),true); finish(); await flush();
  state.tick(); state.tick(); assert.equal(state.sent(),0);
});
test('waits for slow preparation after review', async () => {
  let finish; const state=setup(() => new Promise(resolve => { finish=resolve; }));
  await flush(); state.tick(); state.tick(); state.tick(); assert.equal(state.sent(),0);
  finish(); await flush(); assert.equal(state.sent(),1); assert.equal(state.controller.cancel(),false);
});
