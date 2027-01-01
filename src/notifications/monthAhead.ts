/**
 * Month ahead: one optional summary on the 1st of each month, and the list
 * behind it. Off unless turned on, and kept on this phone only. Pure, so it
 * runs under `npm test`; monthAheadStore.ts saves the choice.
 */

import { addMonths, differenceInCalendarDays, isSameMonth, startOfDay, startOfMonth } from 'date-fns';
import type { SinceItem } from '../types';
import { nextDueOf } from '../domain/items/due.ts';

/** In a notification's data: opens the Month ahead screen when tapped. */
export const OPEN_MONTH = 'month-ahead';

/** How many names fit before "and 3 more". */
const NAMED = 3;

/** The next few 1sts of the month after now (the app may not be opened for a while). */
export function upcomingFirsts(now: Date, count = 2): Date[] {
  return Array.from({ length: count }, (_, i) => addMonths(startOfMonth(now), i + 1));
}

/** Items due in the same month as `first`, soonest first. */
export function dueInMonth<T extends SinceItem>(items: T[], first: Date): T[] {
  return byDue(items).filter(({ due }) => isSameMonth(due, first)).map(({ item }) => item);
}

/** "This month: Gutters, Dentist and Car service", "… and 2 more"; null for a quiet month. */
export function monthBody(names: string[]): string | null {
  if (names.length === 0) return null;
  const shown = names.length > NAMED + 1 ? names.slice(0, NAMED) : names;
  const more = names.length - shown.length;
  const last = more > 0 ? `${more} more` : shown[shown.length - 1];
  const rest = more > 0 ? shown : shown.slice(0, -1);
  return `This month: ${rest.length > 0 ? `${rest.join(', ')} and ${last}` : last}`;
}

/** What the screen shows: already due, and due in the next 30 days. */
export function monthAhead<T extends SinceItem>(items: T[], now: Date): { now: T[]; soon: T[] } {
  const today = startOfDay(now);
  const all = byDue(items).map(({ item, due }) => ({ item, days: differenceInCalendarDays(due, today) }));
  return {
    now: all.filter((x) => x.days <= 0).map((x) => x.item),
    soon: all.filter((x) => x.days > 0 && x.days <= 30).map((x) => x.item),
  };
}

function byDue<T extends SinceItem>(items: T[]): { item: T; due: Date }[] {
  return items
    .flatMap((item) => {
      const due = nextDueOf(item);
      return due ? [{ item, due }] : [];
    })
    .sort((a, b) => a.due.getTime() - b.due.getTime());
}

/** Off when nothing (or nothing readable) was saved. */
export function parseMonthAhead(raw: string | null): boolean {
  if (!raw) return false;
  try {
    return (JSON.parse(raw) as { on?: unknown } | null)?.on === true;
  } catch {
    return false;
  }
}

/** Format version 1. Later versions may add fields only. */
export const serializeMonthAhead = (on: boolean): string => JSON.stringify({ version: 1, on });
