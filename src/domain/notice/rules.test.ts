import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noticeOptionsFor, noticeText, parseNotices, serializeNotices, withNotice } from './rules.ts';
import { comingUpDays } from '../items/due.ts';
import { planNotifications } from '../../notifications/plan.ts';
import { computeItemStatus } from '../../utils/statusUtils.ts';
import type { SinceItem } from '../../types';

const now = new Date(2027, 0, 2, 8);
const passport: SinceItem = {
  id: 'p', name: 'Passport', category: 'Admin', lastDoneDate: '2027-01-01', history: [], repeatValue: null, repeatUnit: null,
  createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z', dueDate: '2031-03-01',
};
const coming = (notices: Record<string, number>) =>
  planNotifications([withNotice(passport, notices)], { now }).find((n) => n.identifier === 'since_p_coming_up');

test('without a choice, the notice is as before', () => {
  assert.equal(comingUpDays(withNotice(passport, {})), 45);
  assert.equal(coming({})!.body, 'Passport due in 45 days');
});

test('a choice moves the first reminder, and nothing else', () => {
  const n = coming({ p: 180 })!;
  assert.equal(n.body, 'Passport due in 180 days');
  assert.equal(n.triggerDate.toDateString(), new Date(2030, 8, 2).toDateString());
  const due = planNotifications([withNotice(passport, { p: 180 })], { now }).find((x) => x.identifier === 'since_p_due')!;
  assert.equal(due.triggerDate.toDateString(), new Date(2031, 2, 1).toDateString());
});

test('"On the day" sends nothing ahead, and still reminds on the day', () => {
  const plan = planNotifications([withNotice(passport, { p: 0 })], { now }).map((n) => n.identifier);
  assert.ok(!plan.includes('since_p_coming_up'));
  assert.ok(plan.includes('since_p_due'));
});

test('the status says "Coming up" from the same day as the reminder', () => {
  const soon = { ...passport, dueDate: new Date(Date.now() + 100 * 86_400_000).toISOString().slice(0, 10) };
  assert.equal(computeItemStatus(withNotice(soon, {})).label, 'All good');
  assert.equal(computeItemStatus(withNotice(soon, { p: 180 })).label, 'Coming up');
});

test('only offers notice shorter than the gap', () => {
  const days = (repeatValue: number | null, repeatUnit: SinceItem['repeatUnit']) =>
    noticeOptionsFor({ repeatValue, repeatUnit }).map((o) => o.days);
  assert.deepEqual(days(1, 'months'), [0, 1, 7, 14]);
  assert.deepEqual(days(1, 'days'), [0]);
  assert.equal(days(null, null).at(-1), 180);
});

test('said plainly', () => {
  assert.equal(noticeText(0), 'on the day');
  assert.equal(noticeText(7), '1 week before');
  assert.equal(noticeText(45), '45 days before');
  assert.equal(noticeText(3), '3 days before');
});

test('storage: round trips, and anything unreadable is no choice', () => {
  assert.deepEqual(parseNotices(serializeNotices({ a: 0, b: 180 })), { a: 0, b: 180 });
  for (const bad of [null, '', 'x', 'null', '{}', '{"days":3}']) assert.deepEqual(parseNotices(bad), {});
  assert.deepEqual(parseNotices('{"version":2,"extra":1,"days":{"a":7,"b":-1,"c":"7","d":1.5}}'), { a: 7 });
});
