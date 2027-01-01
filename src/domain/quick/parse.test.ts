import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, type QuickLine } from './parse.ts';

// A Saturday morning
const now = new Date(2027, 0, 2, 9);
const every = (value: number, unit: NonNullable<QuickLine['repeat']>['unit']) => ({ repeat: { value, unit } });

const CASES: Array<[string, QuickLine | null]> = [
  // Last done
  ['dentist every 6 months, last went 3 March', { name: 'Dentist', lastDoneDate: '2026-03-03', ...every(6, 'months') }],
  ['haircut every 6 weeks last done two weeks ago', { name: 'Haircut', lastDoneDate: '2026-12-19', ...every(6, 'weeks') }],
  ['water filter six-monthly, did it yesterday', { name: 'Water filter', lastDoneDate: '2027-01-01', ...every(6, 'months') }],
  ['car service twice a year last done in November', { name: 'Car service', lastDoneDate: '2026-11-01', ...every(6, 'months') }],
  ['pest inspection once a year, last one was 12 June 2026', { name: 'Pest inspection', lastDoneDate: '2026-06-12', ...every(1, 'years') }],
  ['washing machine clean done today every month', { name: 'Washing machine clean', lastDoneDate: '2027-01-02', ...every(1, 'months') }],
  // Due
  ['Car rego due 5 December every year', { name: 'Car rego', dueDate: '2027-12-05', ...every(1, 'years') }],
  ['cancel Audible trial in 3 months', { name: 'Cancel Audible trial', dueDate: '2027-04-02' }],
  ['7 day trial ends in 7 days', { name: '7 day trial', dueDate: '2027-01-09' }],
  ['Passport expires 14/8/2031', { name: 'Passport', dueDate: '2031-08-14' }],
  ['Pay Sam tomorrow', { name: 'Pay Sam', dueDate: '2027-01-03' }],
  ['Book flu shot by end of April', { name: 'Book flu shot', dueDate: '2027-04-30' }],
  ['Mow the lawn on the weekend', { name: 'Mow the lawn', dueDate: '2027-01-02' }],
  ['bins every Monday', { name: 'Bins', dueDate: '2027-01-04', ...every(1, 'weeks') }],
  ['dentist 3/4', { name: 'Dentist', dueDate: '2027-04-03' }], // day first
  // No date
  ['remind me to change the air filter every three months', { name: 'Change the air filter', ...every(3, 'months') }],
  ['change sheets every fortnight', { name: 'Change sheets', ...every(2, 'weeks') }],
  ['clean the oven every other month', { name: 'Clean the oven', ...every(2, 'months') }],
  ['water the plants 3 times a week', { name: 'Water the plants', ...every(2, 'days') }],
  ['worm the dog quarterly', { name: 'Worm the dog', ...every(3, 'months') }],
  ['smoke alarm battery', { name: 'Smoke alarm battery' }],
  ['call 0412 345 678 about the roof', { name: 'Call 0412 345 678 about the roof' }],
  // Nothing to go on
  ['', null],
  ['every week', null],
  ['  ,, ', null],
];

for (const [line, expected] of CASES) {
  test(line || '(empty)', () => assert.deepEqual(parseLine(line, now), expected));
}

test('a date is the right way round whenever it is said', () => {
  // Late on the last day of the year
  const nye = new Date(2026, 11, 31, 23, 50);
  assert.equal(parseLine('rego due 5 December', nye)?.dueDate, '2027-12-05');
  assert.equal(parseLine('dentist last went 5 December', nye)?.lastDoneDate, '2026-12-05');
  assert.equal(parseLine('bins tomorrow', nye)?.dueDate, '2027-01-01');
  assert.equal(parseLine('bins done yesterday', nye)?.lastDoneDate, '2026-12-30');
  // A last-done date is never in the future, and a due date never in the past
  for (const m of ['January', 'June', 'December']) {
    assert.ok(parseLine(`vet last done 15 ${m}`, now)!.lastDoneDate! <= '2027-01-02', m);
    assert.ok(parseLine(`vet due 15 ${m}`, now)!.dueDate! >= '2027-01-02', m);
  }
});
