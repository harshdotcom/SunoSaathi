import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSentences, critical } from './validation.mjs';
test('preserves money, dates and doses exactly', () => {
  assert.deepEqual(validateSentences('Pay ₹1,250 on 05/12/2026.', ['Pay ₹1,250 on 05/12/2026.']), ['Pay ₹1,250 on 05/12/2026.']);
  assert.throws(() => validateSentences('Take 500 mg.', ['Take 50 mg.']));
  assert.throws(() => validateSentences('Take this tablet.', ['Take 1 tablet.']));
});
test('enforces sentence cap and critical flags', () => {
  assert.throws(() => validateSentences('hello', ['one two three four five six seven eight nine']));
  assert.equal(critical('Take this tablet after food.'), true);
});
test('translates spoken quantities without inventing a tablet dose', () => {
  const source = 'Yeh tablet din mein do baar khana khane ke baad lena, paanch din tak.';
  assert.doesNotThrow(() => validateSentences(source, ['Take this tablet after food.', 'Take it 2 times a day.', 'Take it for 5 days.']));
  assert.throws(() => validateSentences(source, ['Take 1 tablet after food.', 'Take it 2 times a day.', 'Take it for 5 days.']));
});
test('retains repeated quantities and Devanagari digits', () => {
  assert.throws(() => validateSentences('Pay 20 now and 20 later.', ['Pay 20 now.']));
  assert.throws(() => validateSentences('२ गोली लें।', ['३ गोली लें।']));
  assert.doesNotThrow(() => validateSentences('२ गोली लें।', ['२ गोली लें।']));
});
test('flags dates in words and amounts', () => {
  assert.equal(critical('Return on March fifth.'), true);
  assert.equal(critical('Pay 250.'), true);
});
