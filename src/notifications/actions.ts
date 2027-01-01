/**
 * The buttons on a reminder: "Done" and, once something is due, "Not yet".
 * Pure, so it runs under `npm test`; scheduler.ts registers them with the
 * phone and components/ReminderResponses.tsx acts on a tap.
 *
 * Each reminder carries the item and the due date it was about. A reminder
 * can sit on the phone for days, so a tap only records a Done while the item
 * is still due on that same date (service.ts, markDoneFromReminder).
 */

export const ACTION_DONE = 'done';
export const ACTION_NOT_YET = 'not_yet';

/** Android looks a reminder's buttons up by these ids. Don't rename: reminders already scheduled use them. */
export const CATEGORY_COMING_UP = 'since_coming_up';
export const CATEGORY_DUE = 'since_due';

export const REMINDER_CATEGORIES = [
  // Snoozing is only for something due, so a "coming up" reminder has no "Not yet"
  { identifier: CATEGORY_COMING_UP, actions: [{ identifier: ACTION_DONE, buttonTitle: 'Done' }] },
  {
    identifier: CATEGORY_DUE,
    actions: [
      { identifier: ACTION_DONE, buttonTitle: 'Done' },
      { identifier: ACTION_NOT_YET, buttonTitle: 'Not yet' },
    ],
  },
];

/** What a reminder is about. Grouped notices are about several items, so they have none. */
export interface ReminderTarget {
  itemId: string;
  /** YYYY-MM-DD */
  dueOn: string;
}

/** Read a tapped reminder's data; null for grouped notices and reminders from older builds. */
export function readTarget(data: unknown): ReminderTarget | null {
  if (!data || typeof data !== 'object') return null;
  const { itemId, dueOn } = data as Record<string, unknown>;
  return typeof itemId === 'string' && typeof dueOn === 'string' ? { itemId, dueOn } : null;
}
