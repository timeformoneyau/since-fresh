/**
 * Pure display rules for the list and item screens. No I/O and no date
 * library, so they run under the Node test runner.
 */

import type { ItemStatus, StatusLabel } from '../../types';

export type StatusGroupKey = 'look' | 'soon' | 'good' | 'record';

/** Label shown for an item with no repeat (previously "Tracked only"). */
export const ONCE_OFF = 'Once off';

/** Text of the status chip: the status, or "Once off" when there's no repeat. */
export function chipLabel(label: StatusLabel | null): string {
  return label ?? ONCE_OFF;
}

/**
 * How far through its interval an item is, from 0 to 1 (elapsed ÷ interval,
 * clamped). null for once-off items, which have no bar.
 */
export function intervalProgress(status: ItemStatus): number | null {
  if (status.label === null || status.daysUntilDue === null) return null;
  const interval = status.daysSince + status.daysUntilDue;
  if (interval <= 0) return 1;
  return Math.min(1, Math.max(0, status.daysSince / interval));
}

const NEEDS_A_LOOK: ReadonlySet<StatusLabel> = new Set([
  "It's been a while",
  'Getting overdue',
  'Long overdue',
]);
const COMING_UP: ReadonlySet<StatusLabel> = new Set(['Coming up', 'About now']);

/** Which part of the "Most urgent" list a status belongs to. */
export function statusGroup(label: StatusLabel | null): StatusGroupKey {
  if (label === null) return 'record';
  if (NEEDS_A_LOOK.has(label)) return 'look';
  return COMING_UP.has(label) ? 'soon' : 'good';
}

const NUMBERS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const things = (n: number) => `${NUMBERS[n - 1] ?? n} ${n === 1 ? 'thing' : 'things'}`;

/** The sentence in the list's header, e.g. "Three things could use a look." */
export function summarySentence(labels: Array<StatusLabel | null>): string {
  const count = (key: StatusGroupKey) => labels.filter((l) => statusGroup(l) === key).length;
  const look = count('look');
  if (look > 0) return `${things(look)} could use a look.`;
  const soon = count('soon');
  if (soon > 0) return `${things(soon)} coming up.`;
  return 'All good. Nothing needs attention.';
}

const dayWord = (n: number) => (n === 1 ? 'day' : 'days');

/**
 * What goes in an item's ring: the days since it was last done or, for
 * something tracked until a date, the days to go (or past it).
 */
export function ringText(daysSince: number, dueIn: number | null): { value: string; unit: string; label: string } {
  if (dueIn === null) {
    if (daysSince <= 0) return { value: 'Today', unit: '', label: 'Done today' };
    return { value: `${daysSince}`, unit: dayWord(daysSince), label: `${daysSince} ${dayWord(daysSince)} since last done` };
  }
  if (dueIn === 0) return { value: 'Today', unit: '', label: 'Due today' };
  const n = Math.abs(dueIn);
  return dueIn > 0
    ? { value: `${n}`, unit: 'to go', label: `${n} ${dayWord(n)} to go` }
    : { value: `${n}`, unit: 'over', label: `${n} ${dayWord(n)} past the due date` };
}

type Unit = 'days' | 'weeks' | 'months' | 'years';

/** "30 days", "1 week", "6 months". */
export function intervalText(value: number, unit: Unit): string {
  return `${value} ${value === 1 ? unit.slice(0, -1) : unit}`;
}

/** Subtitle on the item screen: "Repeats every 30 days", "Repeats every year", or "Once off". */
export function repeatText(value: number | null, unit: Unit | null): string {
  if (value === null || unit === null) return ONCE_OFF;
  return value === 1 ? `Repeats every ${unit.slice(0, -1)}` : `Repeats every ${intervalText(value, unit)}`;
}

/** "today", "yesterday", "38 days ago". */
export function daysAgoText(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

/** "today", "tomorrow", "in 24 days". */
export function daysAheadText(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

/** Caption under the "Due" marker at the top of a repeating item's history. */
export function dueCaption(daysUntilDue: number, value: number, unit: Unit): string {
  if (daysUntilDue > 0) return `Due ${daysAheadText(daysUntilDue)}`;
  return `${intervalText(value, unit)} after your last one. Still waiting.`;
}

/**
 * Caption for a history entry. gapFromPrevious is the days since the entry
 * before it, or null for the first ever entry. On a date item the first
 * entry is the first time it was done, not when tracking started.
 */
export function entryCaption(gapFromPrevious: number | null, dated = false): string {
  if (gapFromPrevious === null) return dated ? 'First time done' : 'First time · when you started tracking';
  if (gapFromPrevious === 0) return 'Done again · same day as the last';
  if (gapFromPrevious === 1) return 'Done again · 1 day after the last';
  return `Done again · ${gapFromPrevious} days after the last`;
}

/** "4 entries · about every 32 days", "1 entry", or "No entries yet". */
export function historySummary(count: number, usualDays: number | null): string {
  if (count === 0) return 'No entries yet';
  const entries = count === 1 ? '1 entry' : `${count} entries`;
  return usualDays === null ? entries : `${entries} · about every ${usualDays} days`;
}

/** Under a starter on the empty list: "Every 12 months", or how a date starter works. */
export function starterCaption(s: { repeatValue: number; repeatUnit: Unit; until?: { repeat: boolean } }): string {
  if (s.until) return s.until.repeat ? 'Every year, from its due date' : 'Once, by its due date';
  return `Every ${intervalText(s.repeatValue, s.repeatUnit)}`;
}

// ─── Until it's due (date items, due.ts) ─────────────────────────────────────

/** "Last done" on a date item that hasn't been done yet. */
export const NOT_YET = 'Not yet';

/** Under the history of a date item not done yet. */
export const EMPTY_HISTORY = 'Nothing here yet. When you mark it done, it shows up here.';

/** A date item's status line: "Due in 40 days", "Due today", "Overdue by 3 days". */
export function dueLine(daysUntilDue: number): string {
  if (daysUntilDue > 1) return `Due in ${daysUntilDue} days`;
  if (daysUntilDue === 1) return 'Due tomorrow';
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue === -1) return 'Overdue by 1 day';
  return `Overdue by ${-daysUntilDue} days`;
}

/** Subtitle on the item screen: "Until it's due", or "Until it's due · Repeats every year". */
export function untilText(value: number | null, unit: Unit | null): string {
  return value === null || unit === null ? "Until it's due" : `Until it's due · ${repeatText(value, unit)}`;
}
