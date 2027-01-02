import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  chipLabel,
  intervalProgress,
  summarySentence,
  ringText,
  intervalText,
  repeatText,
  daysAgoText,
  daysAheadText,
  dueCaption,
  entryCaption,
  historySummary,
} from './display.ts';
import type { ItemStatus } from '../../types';

const status = (s: Partial<ItemStatus>): ItemStatus => ({
  label: 'All good',
  daysSince: 0,
  daysUntilDue: 30,
  nextDueDate: null,
  ...s,
});

describe('chipLabel', () => {
  test('shows the status, or "Once off" with no repeat', () => {
    assert.equal(chipLabel('Getting overdue'), 'Getting overdue');
    assert.equal(chipLabel(null), 'Once off');
  });
});

describe('intervalProgress', () => {
  test('elapsed over interval', () => {
    assert.equal(intervalProgress(status({ daysSince: 6, daysUntilDue: 24 })), 0.2);
  });
  test('clamped to 1 when overdue', () => {
    assert.equal(intervalProgress(status({ label: 'Getting overdue', daysSince: 38, daysUntilDue: -8 })), 1);
  });
  test('0 on the day it was done', () => {
    assert.equal(intervalProgress(status({ daysSince: 0, daysUntilDue: 30 })), 0);
  });
  test('no bar for once-off items', () => {
    assert.equal(intervalProgress(status({ label: null, daysUntilDue: null })), null);
  });
});

describe('summarySentence', () => {
  test('things that could use a look come first', () => {
    assert.equal(
      summarySentence(['Long overdue', "It's been a while", 'Coming up', 'About now', 'All good', null]),
      'Two things could use a look.',
    );
    assert.equal(summarySentence(['Getting overdue', 'All good']), 'One thing could use a look.');
  });
  test('then what is coming up, then all good', () => {
    assert.equal(summarySentence(['Coming up', 'About now']), 'Two things coming up.');
    assert.equal(summarySentence(['All good', null]), 'All good. Nothing needs attention.');
  });
  test('ten or more in figures', () => {
    assert.equal(summarySentence(Array(12).fill('Long overdue')), '12 things could use a look.');
  });
});

describe('ringText', () => {
  test('days since it was last done', () => {
    assert.deepEqual(ringText(38, null), { value: '38', unit: 'days', label: '38 days since last done' });
    assert.deepEqual(ringText(1, null), { value: '1', unit: 'day', label: '1 day since last done' });
    assert.deepEqual(ringText(0, null), { value: 'Today', unit: '', label: 'Done today' });
  });
  test('tracked until a date: days to go, or past it', () => {
    assert.deepEqual(ringText(3, 9), { value: '9', unit: 'to go', label: '9 days to go' });
    assert.deepEqual(ringText(3, 0), { value: 'Today', unit: '', label: 'Due today' });
    assert.deepEqual(ringText(3, -1), { value: '1', unit: 'over', label: '1 day past the due date' });
  });
});

describe('item screen wording', () => {
  test('repeat subtitle', () => {
    assert.equal(repeatText(30, 'days'), 'Repeats every 30 days');
    assert.equal(repeatText(1, 'years'), 'Repeats every year');
    assert.equal(repeatText(null, null), 'Once off');
    assert.equal(intervalText(1, 'weeks'), '1 week');
  });
  test('days ago and ahead', () => {
    assert.equal(daysAgoText(0), 'today');
    assert.equal(daysAgoText(1), 'yesterday');
    assert.equal(daysAgoText(38), '38 days ago');
    assert.equal(daysAheadText(1), 'tomorrow');
    assert.equal(daysAheadText(24), 'in 24 days');
  });
  test('due marker caption', () => {
    assert.equal(dueCaption(-8, 30, 'days'), '30 days after your last one. Still waiting.');
    assert.equal(dueCaption(0, 30, 'days'), '30 days after your last one. Still waiting.');
    assert.equal(dueCaption(24, 30, 'days'), 'Due in 24 days');
  });
  test('entry captions', () => {
    assert.equal(entryCaption(null), 'First time · when you started tracking');
    assert.equal(entryCaption(33), 'Done again · 33 days after the last');
    assert.equal(entryCaption(1), 'Done again · 1 day after the last');
    assert.equal(entryCaption(0), 'Done again · same day as the last');
  });
  test('history summary', () => {
    assert.equal(historySummary(4, 32), '4 entries · about every 32 days');
    assert.equal(historySummary(1, null), '1 entry');
  });
});

describe("Until it's due: wording for date items", () => {
  test('the status line', async () => {
    const { dueLine } = await import('./display.ts');
    assert.equal(dueLine(40), 'Due in 40 days');
    assert.equal(dueLine(1), 'Due tomorrow');
    assert.equal(dueLine(0), 'Due today');
    assert.equal(dueLine(-1), 'Overdue by 1 day');
    assert.equal(dueLine(-12), 'Overdue by 12 days');
  });

  test('the item screen subtitle, empty history and first entry', async () => {
    const { untilText, historySummary: summary, entryCaption: caption, starterCaption } = await import('./display.ts');
    assert.equal(untilText(null, null), "Until it's due");
    assert.equal(untilText(1, 'years'), "Until it's due · Repeats every year");
    assert.equal(summary(0, null), 'No entries yet');
    assert.equal(caption(null, true), 'First time done');
    assert.equal(caption(null), 'First time · when you started tracking');
    assert.equal(starterCaption({ repeatValue: 12, repeatUnit: 'months', until: { repeat: true } }), 'Every year, from its due date');
    assert.equal(starterCaption({ repeatValue: 6, repeatUnit: 'months' }), 'Every 6 months');
  });

  test('none of it uses words Since avoids', async () => {
    const d = await import('./display.ts');
    const copy = [d.NOT_YET, d.EMPTY_HISTORY, d.untilText(1, 'years'), d.dueLine(-3), d.dueLine(5)].join(' ').toLowerCase();
    for (const word of ['assigned', 'task', 'deadline', '!']) assert.ok(!copy.includes(word), word);
  });
});
