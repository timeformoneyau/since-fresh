/**
 * Details: a free-text note on the item itself (part sizes, phone numbers,
 * what it cost), as opposed to the note on one history entry. Pure.
 */

export const DETAILS_COPY = {
  heading: 'Details',
  add: 'Add details',
  hint: 'Part sizes, phone numbers, what it cost',
} as const;

/** What to store: trimmed, or null for none. */
export const cleanDetails = (text: string): string | null => text.trim() || null;

/** The server has no items.details column yet (migration 008 not run). */
export function isDetailsColumnMissing(error: unknown): boolean {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return (code === 'PGRST204' || code === '42703') && typeof message === 'string' && message.includes('details');
}

/** Rows that carry the same columns, together: a bulk upsert sends null for any a row lacks. */
export function sameColumns<T extends object>(rows: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = Object.keys(row).sort().join();
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}
