import { test } from 'node:test';
import assert from 'node:assert/strict';
import { differenceInCalendarDays } from 'date-fns';
import { HOME_JOBS, ROUGH_NOTE, DEFAULT_CHOICE, isReady, jobsToOffer, roughDate, toInput, type HomeJob } from './jobs.ts';
import { DEFAULT_CATEGORIES } from '../../types/index.ts';
import { intervalToDays, parseDate } from '../../utils/dateUtils.ts';
import { suggestsUntil } from '../../utils/suggestions.ts';

const now = new Date(2027, 0, 2, 9);
const job = (name: string) => HOME_JOBS.find((j) => j.name === name)!;
const daysAgo = (j: HomeJob, when: Parameters<typeof roughDate>[1]) =>
  differenceInCalendarDays(now, parseDate(roughDate(j, when, now)));

test('about 25 jobs, each once, in known categories', () => {
  assert.ok(HOME_JOBS.length >= 20 && HOME_JOBS.length <= 30);
  assert.equal(new Set(HOME_JOBS.map((j) => j.name.toLowerCase())).size, HOME_JOBS.length);
  for (const j of HOME_JOBS) assert.ok((DEFAULT_CATEGORIES as readonly string[]).includes(j.category), j.name);
});

test('tracked the same way as when its name is typed on Add', () => {
  for (const j of HOME_JOBS) assert.equal(suggestsUntil(j.name), !!j.until, j.name);
});

test('"Not sure" is never overdue, and comes due within three months', () => {
  for (const j of HOME_JOBS.filter((x) => !x.until)) {
    const left = intervalToDays(j.repeatValue!, j.repeatUnit!) - daysAgo(j, 'not-sure');
    assert.ok(left > 0 && left <= 90, `${j.name}: ${left}`);
  }
});

test('"This month" is never already due', () => {
  for (const j of HOME_JOBS.filter((x) => !x.until)) {
    assert.ok(daysAgo(j, 'this-month') < intervalToDays(j.repeatValue!, j.repeatUnit!), j.name);
  }
});

test('a rough date says so in the history', () => {
  const input = toInput(job('Gutters'), { ...DEFAULT_CHOICE, when: 'few-months' }, now);
  assert.deepEqual(input, {
    name: 'Gutters', category: 'Household', repeatValue: 12, repeatUnit: 'months',
    lastDoneDate: '2026-10-04', firstNote: ROUGH_NOTE,
  });
});

test('a job with a due date needs one', () => {
  assert.equal(isReady(job('Car rego'), DEFAULT_CHOICE), false);
  const choice = { ...DEFAULT_CHOICE, dueDate: '2027-12-05' };
  assert.equal(isReady(job('Car rego'), choice), true);
  assert.equal(toInput(job('Car rego'), choice, now).dueDate, '2027-12-05');
  assert.equal(isReady(job('Gutters'), DEFAULT_CHOICE), true);
});

test("doesn't offer what's already tracked", () => {
  const names = jobsToOffer(['gutters ', 'Something else']).map((j) => j.name);
  assert.ok(!names.includes('Gutters'));
  assert.equal(names.length, HOME_JOBS.length - 1);
});
