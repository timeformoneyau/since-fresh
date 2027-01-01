/**
 * "You usually do this about every 9 weeks. It's set to every 3 months."
 * Offered on the item screen when the history clearly says something else
 * than the repeat. Pure; store.ts remembers what was turned down.
 *
 * Only for a repeating "since" item (a date item's repeat is someone else's
 * schedule, e.g. a yearly rego), with at least four entries, and only when
 * both the average and the middle gap are a quarter or more off the repeat
 * in the same direction, so one late or early time never prompts it.
 */

import type { RepeatUnit, SinceItem } from '../../types';
import { intervalToDays } from '../../utils/dateUtils.ts';
import { gapsNewestFirst } from '../items/history.ts';
import { isDateItem } from '../items/due.ts';

export interface Interval { value: number; unit: RepeatUnit }

const MIN_GAPS = 3;
/** Habits change: only the latest few gaps count. */
const RECENT = 6;
const OFF_BY = 0.25;

/** A gap in days as people say it: 9 → 9 days, 63 → 9 weeks or 2 months, 360 → 1 year. */
export function roundInterval(days: number): Interval {
  const years = Math.round(days / 365.25);
  if (years >= 1 && Math.abs(days - years * 365.25) <= years * 30) return { value: years, unit: 'years' };
  if (days >= 75) return { value: Math.round(days / 30.44), unit: 'months' };
  if (days >= 25 && days <= 35) return { value: 1, unit: 'months' };
  if (days >= 14) return { value: Math.round(days / 7), unit: 'weeks' };
  return { value: Math.max(1, Math.round(days)), unit: 'days' };
}

/** The repeat this item's history points to, or null when there's nothing worth saying. */
export function suggestInterval(item: SinceItem): Interval | null {
  if (item.repeatValue === null || item.repeatUnit === null || isDateItem(item)) return null;
  const gaps = gapsNewestFirst(item).slice(0, RECENT);
  if (gaps.length < MIN_GAPS) return null;
  const set = intervalToDays(item.repeatValue, item.repeatUnit);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sorted = [...gaps].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const off = (d: number) => (d - set) / set;
  const longer = off(mean) >= OFF_BY && off(median) >= OFF_BY;
  const shorter = off(mean) <= -OFF_BY && off(median) <= -OFF_BY;
  if (!longer && !shorter) return null;
  const suggestion = roundInterval(median);
  return suggestion.value === item.repeatValue && suggestion.unit === item.repeatUnit ? null : suggestion;
}

/** "every 9 weeks", "every month". */
export function everyText({ value, unit }: Interval): string {
  return value === 1 ? `every ${unit.slice(0, -1)}` : `every ${value} ${unit}`;
}

/** Suggestions turned down, by item id: "9 weeks". Asked again only if the history points elsewhere. */
export type Kept = Record<string, string>;

export const keptKey = (i: Interval): string => `${i.value} ${i.unit}`;

export function parseKept(raw: string | null): Kept {
  if (!raw) return {};
  try {
    const kept = (JSON.parse(raw) as { kept?: unknown } | null)?.kept;
    if (typeof kept !== 'object' || kept === null) return {};
    return Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
}

/** Format version 1. Later versions may add fields only. */
export const serializeKept = (kept: Kept): string => JSON.stringify({ version: 1, kept });
