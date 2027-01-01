/**
 * How far ahead to be reminded about one item. Pure, so it runs under
 * `npm test`; store.ts keeps the choices on the phone.
 *
 * - Without a choice, the notice follows the item's gap (due.ts
 *   comingUpDays), as before.
 * - A choice moves the "coming up" reminder and when the item shows as
 *   coming up. The due date and the other reminders don't change.
 * - Like the reminder time and snoozes, it's for this phone only: on a shared
 *   item each person can choose their own.
 */

import type { SinceItem } from '../../types';
import { intervalToDays } from '../../utils/dateUtils.ts';

/** Days of notice by item id. 0 is "on the day". */
export type Notices = Record<string, number>;

/** Storage format version (store.ts). Later versions may add fields only. */
export const NOTICES_VERSION = 1;

export const NOTICE_OPTIONS: { days: number; label: string }[] = [
  { days: 0, label: 'On the day' },
  { days: 1, label: '1 day' },
  { days: 7, label: '1 week' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '1 month' },
  { days: 60, label: '2 months' },
  { days: 90, label: '3 months' },
  { days: 180, label: '6 months' },
];

/** Only what's shorter than the item's gap: a month's notice on something monthly would always be on. */
export function noticeOptionsFor(item: Pick<SinceItem, 'repeatValue' | 'repeatUnit'>): typeof NOTICE_OPTIONS {
  if (item.repeatValue === null || item.repeatUnit === null) return NOTICE_OPTIONS;
  const gap = intervalToDays(item.repeatValue, item.repeatUnit);
  return NOTICE_OPTIONS.filter((o) => o.days < gap);
}

/** An item with this phone's notice attached, for status and reminders. Never stored on the item. */
export type WithNotice<T extends SinceItem = SinceItem> = T & { noticeDays?: number };

export function withNotice<T extends SinceItem>(item: T, notices: Notices): WithNotice<T> {
  const days = notices[item.id];
  return days === undefined ? item : { ...item, noticeDays: days };
}

/** "on the day", "1 week before", "45 days before". */
export function noticeText(days: number): string {
  if (days <= 0) return 'on the day';
  const named = NOTICE_OPTIONS.find((o) => o.days === days);
  return `${named ? named.label : `${days} days`} before`;
}

/** Missing or unreadable data is no choices: reminders then follow the gap, as before. */
export function parseNotices(raw: string | null): Notices {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as { days?: unknown } | null;
    if (!data || typeof data.days !== 'object' || data.days === null) return {};
    const out: Notices = {};
    for (const [id, days] of Object.entries(data.days as Record<string, unknown>)) {
      if (typeof days === 'number' && Number.isInteger(days) && days >= 0 && days <= 365) out[id] = days;
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeNotices(days: Notices): string {
  return JSON.stringify({ version: NOTICES_VERSION, days });
}
