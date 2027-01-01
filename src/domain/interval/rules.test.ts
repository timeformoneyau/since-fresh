import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, format } from 'date-fns';
import { everyText, parseKept, roundInterval, serializeKept, suggestInterval } from './rules.ts';
import type { RepeatUnit, SinceItem } from '../../types';

/** An item whose gaps, oldest first, are `gaps`. */
function item(gaps: number[], repeatValue: number | null, repeatUnit: RepeatUnit | null, over: Partial<SinceItem> = {}): SinceItem {
  let day = new Date(2025, 0, 1);
  const dates = [day, ...gaps.map((g) => (day = addDays(day, g)))].map((d) => format(d, 'yyyy-MM-dd')).reverse();
  return {
    id: 'a', name: 'Filter', category: 'Household', lastDoneDate: dates[0], history: dates.map((date, i) => ({ id: `e${i}`, date })),
    repeatValue, repeatUnit, createdAt: 'c', updatedAt: 'u', ...over,
  };
}

test('gaps as people say them', () => {
  const said = (d: number) => everyText(roundInterval(d));
  assert.deepEqual([1, 9, 14, 20, 30, 42, 63, 91, 180, 360, 450, 730].map(said), [
    'every day', 'every 9 days', 'every 2 weeks', 'every 3 weeks', 'every month', 'every 6 weeks', 'every 9 weeks',
    'every 3 months', 'every 6 months', 'every year', 'every 15 months', 'every 2 years',
  ]);
});

test('offered when the history clearly differs, either way', () => {
  assert.deepEqual(suggestInterval(item([62, 65, 63], 1, 'months')), { value: 9, unit: 'weeks' });
  assert.deepEqual(suggestInterval(item([30, 29, 32], 3, 'months')), { value: 1, unit: 'months' });
});

test('not offered when close, too early to say, or thrown by one odd gap', () => {
  assert.equal(suggestInterval(item([88, 95, 101], 3, 'months')), null);
  assert.equal(suggestInterval(item([60, 60], 1, 'months')), null);
  assert.equal(suggestInterval(item([30, 30, 200, 30], 1, 'months')), null);
});

test('not for a once-off or an item with a due date', () => {
  assert.equal(suggestInterval(item([60, 60, 60], null, null)), null);
  assert.equal(suggestInterval(item([60, 60, 60], 1, 'months', { dueDate: '2027-02-01' })), null);
});

test('only the latest gaps count', () => {
  assert.equal(suggestInterval(item([300, 300, 300, 30, 30, 30, 30, 30, 30], 1, 'months')), null);
});

test('storage: unreadable is none', () => {
  assert.deepEqual(parseKept(serializeKept({ a: '9 weeks' })), { a: '9 weeks' });
  for (const bad of ['', 'x', 'null', '{}', '{"kept":{"a":1}}']) assert.deepEqual(parseKept(bad), {});
});
