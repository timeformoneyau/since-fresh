import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowsThatFit, widgetRows } from './rows.ts';
import type { SinceItem } from '../types';

const now = new Date(2027, 0, 20, 22);
const item = (id: string, dueDate: string | null, over: Partial<SinceItem> = {}): SinceItem => ({
  id, name: id, category: 'Admin', lastDoneDate: '2026-12-01', history: [], repeatValue: null, repeatUnit: null,
  createdAt: 'c', updatedAt: 'u', dueDate, ...over,
});

test('soonest first, with dates that read plainly', () => {
  const items = [item('next year', '2028-02-01'), item('tomorrow', '2027-01-21'), item('late', '2027-01-05'), item('once off', null), item('today', '2027-01-20'), item('later', '2027-02-08')];
  assert.deepEqual(widgetRows(items, now, null, 8).map((r) => [r.name, r.when, r.due]), [
    ['late', 'Was due 5 Jan', true], ['today', 'Today', true], ['tomorrow', 'Tomorrow', false],
    ['later', '8 Feb', false], ['next year', '1 Feb 2028', false],
  ]);
  assert.equal(widgetRows(items, now, null, 2).length, 2);
});

test('leaves out what someone else looks after, as reminders do', () => {
  const shared = { householdId: 'h', lookedAfterBy: 'sam' };
  assert.deepEqual(widgetRows([item('sams', '2027-01-21', shared)], now, 'me', 8), []);
  assert.equal(widgetRows([item('sams', '2027-01-21', shared)], now, 'sam', 8).length, 1);
});

test('rows that fit', () => {
  assert.deepEqual([40, 110, 180, 400, 2000].map(rowsThatFit), [1, 1, 3, 8, 8]);
});
