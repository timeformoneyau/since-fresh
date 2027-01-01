import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueInMonth, monthAhead, monthBody, parseMonthAhead, serializeMonthAhead, upcomingFirsts } from './monthAhead.ts';
import { planNotifications, MAX_PER_DAY } from './plan.ts';
import type { SinceItem } from '../types';

const now = new Date(2027, 0, 20, 8);
const dated = (name: string, dueDate: string): SinceItem => ({
  id: name, name, category: 'Admin', lastDoneDate: '2026-12-01', history: [], repeatValue: null, repeatUnit: null,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', dueDate,
});

test('names a few, then counts the rest', () => {
  assert.equal(monthBody([]), null);
  assert.equal(monthBody(['A']), 'This month: A');
  assert.equal(monthBody(['A', 'B']), 'This month: A and B');
  assert.equal(monthBody(['A', 'B', 'C', 'D']), 'This month: A, B, C and D');
  assert.equal(monthBody(['A', 'B', 'C', 'D', 'E']), 'This month: A, B, C and 2 more');
});

test('the next 1sts, across a year end', () => {
  assert.deepEqual(upcomingFirsts(new Date(2026, 11, 31)).map((d) => d.toDateString()),
    [new Date(2027, 0, 1).toDateString(), new Date(2027, 1, 1).toDateString()]);
});

const items = [dated('Late Feb', '2027-02-28'), dated('Early Feb', '2027-02-01'), dated('Mar', '2027-03-01'), dated('Jan', '2027-01-25')];

test('a month holds its first and last days, soonest first', () => {
  assert.deepEqual(dueInMonth(items, new Date(2027, 1, 1)).map((i) => i.name), ['Early Feb', 'Late Feb']);
});

test('off unless turned on; on, one on the 1st of a month with something due', () => {
  const month = (on?: boolean) => planNotifications(items, { now, monthAhead: on }).filter((n) => n.identifier.includes('_month_'));
  assert.deepEqual(month(), []);
  assert.deepEqual(month(true).map((n) => [n.identifier, n.body]), [
    ['since_month_2027-02-01', 'This month: Early Feb and Late Feb'],
    ['since_month_2027-03-01', 'This month: Mar'],
  ]);
});

test('keeps to the daily cap, and is one of the two that day', () => {
  const busy = ['a', 'b', 'c'].map((n) => dated(n, '2027-02-01'));
  const first = planNotifications(busy, { now, monthAhead: true }).filter((n) => n.triggerDate.toDateString() === new Date(2027, 1, 1).toDateString());
  assert.equal(first.length, MAX_PER_DAY);
  assert.ok(first.some((n) => n.identifier.includes('_month_')));
});

test('the screen: due now, and the next 30 days', () => {
  const view = monthAhead([dated('Over', '2027-01-10'), dated('Today', '2027-01-20'), dated('Day 30', '2027-02-19'), dated('Day 31', '2027-02-20')], now);
  assert.deepEqual(view.now.map((i) => i.name), ['Over', 'Today']);
  assert.deepEqual(view.soon.map((i) => i.name), ['Day 30']);
});

test('storage: unreadable is off', () => {
  assert.equal(parseMonthAhead(serializeMonthAhead(true)), true);
  assert.equal(parseMonthAhead(serializeMonthAhead(false)), false);
  for (const bad of [null, '', 'x', 'null', '{}', '{"on":"yes"}']) assert.equal(parseMonthAhead(bad), false);
});
