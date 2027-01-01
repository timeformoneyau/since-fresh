import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planNotifications } from './plan.ts';
import { ACTION_DONE, ACTION_NOT_YET, CATEGORY_COMING_UP, CATEGORY_DUE, REMINDER_CATEGORIES, readTarget } from './actions.ts';
import type { SinceItem } from '../types';

const now = new Date(2027, 0, 2, 8, 0);
const item = (over: Partial<SinceItem>): SinceItem => ({
  id: 'a', name: 'Gutters', category: 'Household', lastDoneDate: '2026-12-10', history: [],
  repeatValue: 30, repeatUnit: 'days', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z', ...over,
});

test('each item reminder carries its item, due date and buttons', () => {
  const plan = planNotifications([item({})], { now });
  const by = (suffix: string) => plan.find((n) => n.identifier.endsWith(suffix))!;
  const target = { itemId: 'a', dueOn: '2027-01-09' };
  assert.equal(by('_coming_up').category, CATEGORY_COMING_UP);
  assert.equal(by('_due').category, CATEGORY_DUE);
  assert.equal(by('_overdue_7').category, CATEGORY_DUE);
  for (const s of ['_coming_up', '_due', '_overdue_7']) assert.deepEqual(by(s).target, target);
});

test('a date item uses its own due date', () => {
  const plan = planNotifications([item({ dueDate: '2027-03-01' })], { now });
  assert.equal(plan.find((n) => n.identifier.endsWith('_due'))!.target!.dueOn, '2027-03-01');
});

test('a reminder after a snooze keeps the real due date', () => {
  const overdue = item({ lastDoneDate: '2026-12-01' }); // due 31 Dec
  const plan = planNotifications([overdue], {
    now,
    snoozes: { a: { until: '2027-01-05', lastDoneDate: '2026-12-01', repeatValue: 30, repeatUnit: 'days' } },
  });
  const end = plan.find((n) => n.identifier.endsWith('_snooze_end'))!;
  assert.equal(end.category, CATEGORY_DUE);
  assert.deepEqual(end.target, { itemId: 'a', dueOn: '2026-12-31' });
});

test('grouped notices cover several items, so they have no buttons', () => {
  const grouped = planNotifications([item({})], { now }).filter((n) => n.identifier.includes('grouped'));
  assert.ok(grouped.length > 0);
  for (const n of grouped) { assert.equal(n.category, undefined); assert.equal(n.target, undefined); }
});

test('"Not yet" is only offered once something is due', () => {
  const ids = (c: string) => REMINDER_CATEGORIES.find((x) => x.identifier === c)!.actions.map((a) => a.identifier);
  assert.deepEqual(ids(CATEGORY_COMING_UP), [ACTION_DONE]);
  assert.deepEqual(ids(CATEGORY_DUE), [ACTION_DONE, ACTION_NOT_YET]);
});

test('reads reminders from older builds, and anything unexpected, as having no target', () => {
  assert.deepEqual(readTarget({ itemId: 'a', dueOn: '2027-01-09' }), { itemId: 'a', dueOn: '2027-01-09' });
  for (const bad of [undefined, null, {}, 'x', { itemId: 'a' }, { itemId: 1, dueOn: '2027-01-09' }]) {
    assert.equal(readTarget(bad), null);
  }
});
