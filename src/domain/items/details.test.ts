import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDetails, isDetailsColumnMissing, sameColumns } from './details.ts';
import { itemProblem, parkedMessage, refusalCode, REFUSAL } from '../sync/limits.ts';
import { mergeItems } from '../sync/runSync.ts';
import { planRestore, readBackup, toBackup } from '../backup/backup.ts';
import type { SinceItem } from '../../types';

const item = (over: Partial<SinceItem> = {}): SinceItem => ({
  id: 'a', name: 'Filter', category: 'Household', lastDoneDate: '2026-12-01', history: [{ id: 'e', date: '2026-12-01' }],
  repeatValue: null, repeatUnit: null, createdAt: 'c', updatedAt: 'u', ...over,
});

test('blank is none', () => {
  assert.equal(cleanDetails('  \n'), null);
  assert.equal(cleanDetails(' 400 x 600 '), '400 x 600');
});

test('only a missing details column counts as missing', () => {
  assert.ok(isDetailsColumnMissing({ code: 'PGRST204', message: "Could not find the 'details' column of 'items' in the schema cache" }));
  assert.ok(isDetailsColumnMissing({ code: '42703', message: 'column items.details does not exist' }));
  assert.ok(!isDetailsColumnMissing({ code: 'PGRST204', message: "Could not find the 'due_date' column" }));
  assert.ok(!isDetailsColumnMissing(new Error('details')));
  assert.ok(!isDetailsColumnMissing(null));
});

test('rows are grouped by the columns they carry', () => {
  assert.deepEqual(sameColumns([{ a: 1 }, { a: 2, b: 1 }, { a: 3 }]), [[{ a: 1 }, { a: 3 }], [{ a: 2, b: 1 }]]);
});

test('too long is caught on the phone, and the server refusal is understood', () => {
  assert.equal(itemProblem(item({ details: 'x'.repeat(5000) })), null);
  assert.equal(itemProblem(item({ details: 'x'.repeat(5001) })), REFUSAL.detailsTooLong);
  assert.equal(refusalCode({ hint: 'since_item_details_too_long' }), 'SN009');
  assert.match(parkedMessage('SN009'), /details are too long/);
});

test('a cloud copy without details keeps this phone\'s; one with them wins, even when cleared', () => {
  const mine = [item({ details: 'mine' })];
  const merged = (cloud: Partial<SinceItem>) => mergeItems(mine, [item({ name: 'New name', ...cloud })], new Set())[0];
  assert.deepEqual([merged({}).name, merged({}).details], ['New name', 'mine']);
  assert.equal(merged({ details: 'theirs' }).details, 'theirs');
  assert.equal(merged({ details: null }).details, null);
});

test('a backup carries them', () => {
  const back = readBackup(toBackup([item({ details: '400 x 600' })], 'now'));
  assert.equal(planRestore([], back, () => 'new', 'now').added[0].details, '400 x 600');
});
