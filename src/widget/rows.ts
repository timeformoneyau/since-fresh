/** What the home-screen widget shows. Pure; SinceWidget.tsx draws it. */

import { differenceInCalendarDays, format, isSameYear } from 'date-fns';
import type { SinceItem } from '../types';
import { nextDueOf } from '../domain/items/due.ts';
import { remindsMe } from '../notifications/plan.ts';

export interface WidgetRow {
  id: string;
  name: string;
  /** "Was due 5 Jan", "Today", "Tomorrow", "8 Jan". A date, so it doesn't go stale between updates. */
  when: string;
  due: boolean;
}

/** Soonest first: everything with a due date that this phone reminds about. */
export function widgetRows(items: SinceItem[], now: Date, me: string | null, max: number): WidgetRow[] {
  return items
    .flatMap((item) => {
      const due = remindsMe(item, me) ? nextDueOf(item) : null;
      return due ? [{ item, due }] : [];
    })
    .sort((a, b) => a.due.getTime() - b.due.getTime())
    .slice(0, max)
    .map(({ item, due }) => {
      const days = differenceInCalendarDays(due, now);
      const date = format(due, isSameYear(due, now) ? 'd MMM' : 'd MMM yyyy');
      const when = days < 0 ? `Was due ${date}` : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : date;
      return { id: item.id, name: item.name, when, due: days <= 0 };
    });
}

export const ROW_HEIGHT = 36;
const HEADER_AND_PADDING = 56;

/** How many rows fit in a widget this tall (dp). */
export const rowsThatFit = (height: number): number =>
  Math.max(1, Math.min(8, Math.floor((height - HEADER_AND_PADDING) / ROW_HEIGHT)));
