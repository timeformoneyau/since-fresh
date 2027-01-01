/**
 * Item Service — the single entry point for all item mutations.
 *
 * Screens must not import directly from storage, notifications, or sync.
 * All persistence, notification, and sync coordination lives here.
 *
 * Local-first (decision D1, option B): every mutation writes to AsyncStorage
 * and schedules notifications synchronously, then records the change in the
 * sync queue and kicks off a background sync. Nothing here awaits the network,
 * so every operation succeeds offline and the UI is never blocked by it.
 */

import { randomUUID } from 'expo-crypto';
import { SinceItem, CompletionEvent } from '../../types';
import { CreateItemInput, UpdateItemInput, DerivedItem } from './types';
import { loadItems, saveItems } from './storage';
import { deriveItem } from './derive';
import { sortItems } from '../../utils/statusUtils';
import { todayString } from '../../utils/dateUtils';
import { format } from 'date-fns';
import { rescheduleAllNotifications } from '../../notifications/scheduler';
import { saveReminderTime } from '../../notifications/reminderTimeStore';
import { saveMonthAhead } from '../../notifications/monthAheadStore';
import type { ReminderTime } from '../../notifications/reminderTime';
import { enqueueUpsert, enqueueDelete, enqueueEntryUpsert, enqueueEntryDelete, parkedMessages } from '../sync/queue';
import { syncInBackground } from '../sync/engine';
import { withoutCompletion, copyForRestore } from './undo';
import { cleanDetails } from './details';
import { isDateItem, isDueDate, dueDateAfterDone, nextDueOf } from './due';
import {
  withHistory,
  hasEntryOn,
  addEntry,
  updateEntry,
  deleteEntry,
  sortNewestFirst,
} from './history';

import { toBackup, readBackup, planRestore, describeRestore } from '../backup/backup';
import { loadHouseholdState } from '../household/store';
import { canChangeSharing, canDelete, canLookAfter, isShared } from '../household/rules';
import { loadSnoozes, saveSnoozes } from '../snooze/store';
import { loadNotices, saveNotices } from '../notice/store';
import { withNotice } from '../notice/rules';
import { activeSnoozeUntil, canSnooze, makeSnooze, type SnoozeOption } from '../snooze/rules';

export { canUndoDone } from './undo';
export { BackupError } from '../backup/backup';
export { HistoryError, dateBounds, usualIntervalDays, gapsNewestFirst } from './history';

type ItemsListener = () => void;
const listeners = new Set<ItemsListener>();

/**
 * Subscribe to changes made by an undo or a reminder's Done (possibly while
 * the list or the item is already on screen). Returns an unsubscribe function.
 */
export function onItemsChanged(listener: ItemsListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notifyItemsChanged(): void {
  listeners.forEach((l) => l());
}

/** New ids are UUIDs. Ids created by earlier builds stay as they are. */
function generateId(): string {
  return randomUUID();
}

/**
 * What a change touched, so sync sends just that (sync/queueOps.ts): the
 * item's own fields, and/or one history entry. Marking done doesn't touch the
 * fields, so it never sends this phone's copy of them over another phone's
 * newer edit.
 */
type Change = { fields?: boolean; entryChanged?: string; entryDeleted?: string };

/** Save one changed item, reschedule its notifications and record it for sync. */
async function persist(items: SinceItem[], updated: SinceItem, change: Change): Promise<DerivedItem> {
  const next = items.map((i) => (i.id === updated.id ? updated : i));
  await saveItems(next);
  await rescheduleAllNotifications(next);

  if (change.fields) await enqueueUpsert(updated.id);
  if (change.entryChanged) await enqueueEntryUpsert({ itemId: updated.id, entryId: change.entryChanged });
  if (change.entryDeleted) await enqueueEntryDelete({ itemId: updated.id, entryId: change.entryDeleted });
  syncInBackground();

  return deriveItem(updated);
}

async function loadOne(itemId: string): Promise<{ items: SinceItem[]; existing: SinceItem }> {
  const items = await loadItems();
  const existing = items.find((i) => i.id === itemId);
  if (!existing) throw new Error(`Item not found: ${itemId}`);
  return { items, existing };
}

/**
 * Why this item's change can't sync yet (a size limit the server refused,
 * sync/limits.ts), in plain words, or null. Editing the item tries again.
 */
export async function getSyncProblem(itemId: string): Promise<string | null> {
  const item = (await loadItems()).find((i) => i.id === itemId);
  if (!item) return null;
  return (await parkedMessages([item]))[item.id] ?? null;
}

/** How many items have a change that can't sync yet. */
export async function countSyncProblems(): Promise<number> {
  return Object.keys(await parkedMessages(await loadItems())).length;
}

/** Derived fields plus this phone's snooze and chosen notice, if any. */
async function withSnoozes(items: SinceItem[]): Promise<DerivedItem[]> {
  const snoozes = await loadSnoozes();
  const notices = await loadNotices();
  const now = new Date();
  return items.map((i) => ({ ...deriveItem(withNotice(i, notices)), snoozedUntil: activeSnoozeUntil(i, snoozes, now) }));
}

/** Load all items, sorted for display, with derived fields attached. */
export async function getDerivedItems(): Promise<DerivedItem[]> {
  const items = await loadItems();
  return sortItems(await withSnoozes(items)) as DerivedItem[];
}

/** Load a single item by ID with derived fields. Returns null if not found. */
export async function getDerivedItemById(itemId: string): Promise<DerivedItem | null> {
  const items = await loadItems();
  const item = items.find((i) => i.id === itemId);
  return item ? (await withSnoozes([item]))[0] : null;
}

/**
 * "Not yet": quiet this item's reminders for a while, on this phone only
 * (snooze/rules.ts). The item itself is untouched, so nothing syncs. Only
 * for an item that is due or overdue. Returns the day reminders start again.
 */
export async function snoozeItem(itemId: string, option: SnoozeOption): Promise<string> {
  const { items, existing } = await loadOne(itemId);
  const now = new Date();
  if (!canSnooze(existing, now)) throw new Error('Only something that is due can be snoozed.');
  const snooze = makeSnooze(existing, option, now);
  await saveSnoozes({ ...(await loadSnoozes()), [itemId]: snooze });
  await rescheduleAllNotifications(items);
  return snooze.until;
}

/** Undo a snooze: reminders as before. */
export async function clearSnooze(itemId: string): Promise<void> {
  const { [itemId]: _gone, ...rest } = await loadSnoozes();
  await saveSnoozes(rest);
  await rescheduleAllNotifications(await loadItems());
  notifyItemsChanged();
}

/**
 * How far ahead this phone reminds about an item, or null for the usual
 * (notice/rules.ts). The item itself is untouched, so nothing syncs.
 */
export async function setNotice(itemId: string, days: number | null): Promise<void> {
  const { items } = await loadOne(itemId);
  const ids = new Set(items.map((i) => i.id));
  const kept = Object.fromEntries(
    Object.entries(await loadNotices()).filter(([id]) => ids.has(id) && id !== itemId),
  );
  await saveNotices(days === null ? kept : { ...kept, [itemId]: days });
  await rescheduleAllNotifications(items);
}

/** Refused here, as the server would refuse it (005_looked_after_by.sql). */
const LOOK_AFTER_REFUSED = 'Only someone in the household can look after a shared item.';

/** Refused here, so a date the server would refuse never sits in the sync queue. */
const DUE_DATE_REFUSED = 'Choose a due date.';
const SWITCH_REFUSED = "An item can't switch between \"since\" and \"until\" yet.";

/**
 * Create a new item, persist it, and schedule its notifications.
 */
export async function createItem(input: CreateItemInput): Promise<DerivedItem> {
  return (await createItems([input]))[0];
}

/**
 * Create several items at once (home setup): saved and scheduled together, so
 * it's all of them or none, and reminders are planned once.
 *
 * A "since" item is seeded with an initial history entry, so the log starts
 * from the date the user says it was last done. A date item ("until it's
 * due") starts with no history: it hasn't been done yet, and lastDoneDate is
 * today, the day it was added (due.ts).
 */
export async function createItems(inputs: CreateItemInput[]): Promise<DerivedItem[]> {
  const household = await loadHouseholdState();
  const added = inputs.map((input) => newItem(input, household));
  const all = [...(await loadItems()), ...added];
  await saveItems(all);
  await rescheduleAllNotifications(all);

  for (const item of added) await enqueueUpsert(item.id);
  syncInBackground();

  return added.map(deriveItem);
}

function newItem(input: CreateItemInput, household: Awaited<ReturnType<typeof loadHouseholdState>>): SinceItem {
  const now = new Date().toISOString();
  const dated = input.dueDate !== undefined && input.dueDate !== null;
  if (dated && !isDueDate(input.dueDate)) throw new Error(DUE_DATE_REFUSED);
  const lastDoneDate = dated ? todayString() : input.lastDoneDate;
  const history: CompletionEvent[] = dated ? [] : [
    { id: generateId(), date: lastDoneDate, createdAt: now, ...(input.firstNote ? { note: input.firstNote } : {}) },
  ];
  const item: SinceItem = {
    id: generateId(),
    name: input.name,
    category: input.category,
    lastDoneDate,
    history,
    repeatValue: input.repeatValue,
    repeatUnit: input.repeatUnit,
    createdAt: now,
    updatedAt: now,
    ...(input.householdId ? { householdId: input.householdId } : {}),
    ...(input.householdId && input.lookedAfterBy ? { lookedAfterBy: input.lookedAfterBy } : {}),
    ...(dated ? { dueDate: input.dueDate } : {}),
  };
  if (!canLookAfter(item, item.lookedAfterBy ?? null, household)) {
    throw new Error(LOOK_AFTER_REFUSED);
  }
  return item;
}

/**
 * Update fields on an existing item, persist, and reschedule its
 * notifications. Switching between Repeats and Once off keeps the history.
 *
 * A changed lastDoneDate edits the newest history entry (within the same
 * bounds as editing it on the item screen), since lastDoneDate always comes
 * from the history. Throws HistoryError when the date isn't allowed. A date
 * item not done yet has no entry to edit, so its lastDoneDate stays put.
 *
 * A date item's due date can change; an item can't become, or stop being, a
 * date item here (v1).
 */
export async function updateItem(itemId: string, updates: UpdateItemInput): Promise<DerivedItem> {
  const { items, existing } = await loadOne(itemId);
  if (updates.dueDate !== undefined) {
    if (!isDateItem(existing)) throw new Error(SWITCH_REFUSED);
    if (!isDueDate(updates.dueDate)) throw new Error(DUE_DATE_REFUSED);
  }
  // The server refuses a sharing change from anyone but the item's creator
  // (004_households.sql); refused here so it never sits in the sync queue.
  if (
    updates.householdId !== undefined &&
    (updates.householdId ?? null) !== (existing.householdId ?? null) &&
    !canChangeSharing(existing, await loadHouseholdState())
  ) {
    throw new Error('Only the person who added this can change who it is for.');
  }
  const now = new Date().toISOString();
  const { lastDoneDate, details, ...fields } = updates;

  let updated: SinceItem = {
    ...existing,
    ...fields,
    ...(details !== undefined ? { details: cleanDetails(details) } : {}),
    id: existing.id,
    history: existing.history,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
  // Just me: nobody looks after it (the server clears it too), and choosing
  // someone for it is refused
  if (!isShared(updated)) {
    if (updates.lookedAfterBy) throw new Error(LOOK_AFTER_REFUSED);
    if (updated.lookedAfterBy) updated = { ...updated, lookedAfterBy: null };
  }
  if (
    updated.lookedAfterBy !== existing.lookedAfterBy &&
    !canLookAfter(updated, updated.lookedAfterBy ?? null, await loadHouseholdState())
  ) {
    throw new Error(LOOK_AFTER_REFUSED);
  }
  if (lastDoneDate !== undefined && lastDoneDate !== existing.lastDoneDate && existing.history.length > 0) {
    const newest = sortNewestFirst(existing.history)[0];
    updated = updateEntry(updated, newest.id, { date: lastDoneDate }, todayString(), now);
    return persist(items, updated, { fields: true, entryChanged: newest.id });
  }

  return persist(items, updated, { fields: true });
}

/**
 * Say who looks after a shared item: a member, or null for Anyone. Any member
 * can, for anyone in the household. Only that person is reminded; it changes
 * nothing else about the item.
 */
export async function setLookedAfterBy(itemId: string, userId: string | null): Promise<DerivedItem> {
  return updateItem(itemId, { lookedAfterBy: userId });
}

/**
 * Mark an item as done today (or on a specific date): adds a history entry.
 * Doing it twice on the same day changes nothing, and entryId is then null
 * (there's nothing to undo).
 *
 * A date item ("until it's due", due.ts) also moves its due date: on by the
 * repeat from the previous due date, until it's after the day done, or, if
 * it doesn't repeat, cleared, so it becomes a once-off record. That's a
 * field change too, so the fields are queued for sync with the entry.
 */
export async function markItemDone(
  itemId: string,
  doneDate?: string,
): Promise<{ item: DerivedItem; entryId: string | null }> {
  const date = doneDate ?? todayString();
  const { items, existing } = await loadOne(itemId);
  if (hasEntryOn(existing, date)) return { item: deriveItem(existing), entryId: null };

  const entryId = generateId();
  let updated = addEntry(existing, { id: entryId, date }, todayString(), new Date().toISOString());
  const dated = isDateItem(existing);
  if (dated) updated = { ...updated, dueDate: dueDateAfterDone(existing, date) };
  return { item: await persist(items, updated, { entryChanged: entryId, fields: dated }), entryId };
}

export type ReminderDone =
  | { outcome: 'done'; item: DerivedItem; entryId: string; previousLastDoneDate: string; previousDueDate: string | null }
  | { outcome: 'already'; item: SinceItem }
  | { outcome: 'changed'; item: SinceItem }
  | { outcome: 'gone' };

/**
 * "Done" tapped on a reminder. A reminder can wait on the phone for days, so
 * this records nothing unless the item is still due on the date the reminder
 * was about (dueOn): it may have been done since, here or on another phone.
 * That also means the same tap can never be recorded twice.
 */
export async function markDoneFromReminder(itemId: string, dueOn: string): Promise<ReminderDone> {
  const existing = (await loadItems()).find((i) => i.id === itemId);
  if (!existing) return { outcome: 'gone' };
  if (hasEntryOn(existing, todayString())) return { outcome: 'already', item: existing };
  const due = nextDueOf(existing);
  if (!due || format(due, 'yyyy-MM-dd') !== dueOn) return { outcome: 'changed', item: existing };

  const { item, entryId } = await markItemDone(itemId);
  if (!entryId) return { outcome: 'already', item: existing };
  notifyItemsChanged();
  return {
    outcome: 'done',
    item,
    entryId,
    previousLastDoneDate: existing.lastDoneDate,
    previousDueDate: existing.dueDate ?? null,
  };
}

/** Add a past entry ("Did it on another day?"). Throws HistoryError for a future date. */
export async function addHistoryEntry(itemId: string, date: string, note?: string): Promise<DerivedItem> {
  const { items, existing } = await loadOne(itemId);
  const entryId = generateId();
  const updated = addEntry(existing, { id: entryId, date, note }, todayString(), new Date().toISOString());
  return persist(items, updated, { entryChanged: entryId });
}

/**
 * Change an entry's date and/or note. The date must stay between the entries
 * either side (today for the newest). Throws HistoryError otherwise.
 */
export async function updateHistoryEntry(
  itemId: string,
  entryId: string,
  changes: { date?: string; note?: string },
): Promise<DerivedItem> {
  const { items, existing } = await loadOne(itemId);
  const updated = updateEntry(existing, entryId, changes, todayString(), new Date().toISOString());
  return persist(items, updated, { entryChanged: entryId });
}

/** Delete an entry. The last one can't go (HistoryError 'last-entry'). */
export async function deleteHistoryEntry(itemId: string, entryId: string): Promise<DerivedItem> {
  const { items, existing } = await loadOne(itemId);
  const updated = deleteEntry(existing, entryId, new Date().toISOString());
  return persist(items, updated, { entryDeleted: entryId });
}

/**
 * Undo a completion recorded by markItemDone (see undo.ts for the rules).
 * Returns the item unchanged when there is nothing to undo. previousDueDate
 * (the item's dueDate just before, null if none) puts a date item's due date
 * back; that change is queued for sync with the entry's removal.
 */
export async function undoMarkDone(
  itemId: string,
  eventId: string,
  previousLastDoneDate?: string,
  previousDueDate?: string | null,
): Promise<DerivedItem> {
  const items = await loadItems();
  const existing = items.find((i) => i.id === itemId);
  if (!existing) throw new Error(`Item not found: ${itemId}`);

  const now = new Date().toISOString();
  const undone = withoutCompletion(existing, eventId, now, previousLastDoneDate, previousDueDate);
  if (!undone) return deriveItem(existing);
  const updated = withHistory(undone, undone.history, now);

  const next = items.map((i) => (i.id === itemId ? updated : i));
  await saveItems(next);
  await rescheduleAllNotifications(next);

  if ((updated.dueDate ?? null) !== (existing.dueDate ?? null)) await enqueueUpsert(updated.id);
  await enqueueEntryDelete({ itemId: updated.id, entryId: eventId });
  syncInBackground();
  notifyItemsChanged();

  return deriveItem(updated);
}

/**
 * Delete an item and fully recompute notifications for the remaining set.
 * Full recompute is needed because grouped overdue counts may change.
 * Returns the deleted item so it can be put back with restoreDeletedItem.
 */
export async function deleteItem(itemId: string): Promise<SinceItem | null> {
  const items = await loadItems();
  const deleted = items.find((i) => i.id === itemId) ?? null;
  // Someone else's shared item can only be deleted by the household's owner
  if (deleted && !canDelete(deleted, await loadHouseholdState())) {
    throw new Error('Only the person who added this, or the household owner, can delete it.');
  }
  const remaining = items.filter((i) => i.id !== itemId);
  await saveItems(remaining);
  await rescheduleAllNotifications(remaining);

  await enqueueDelete(
    itemId,
    deleted && (deleted.ownerId || deleted.householdId)
      ? { ownerId: deleted.ownerId, householdId: deleted.householdId }
      : undefined,
  );
  syncInBackground();

  return deleted;
}

/**
 * Undo a delete: put the item back as it was, under a new id (the old id is
 * tombstoned once the delete syncs — see copyForRestore).
 */
export async function restoreDeletedItem(item: SinceItem): Promise<DerivedItem> {
  // Back under this account (a new id needs a new row, and only its own
  // rows can be added), still shared if it was.
  const { ownerId: _previousOwner, ...mine } = item;
  const restored = copyForRestore(mine, generateId(), new Date().toISOString());
  const items = await loadItems();
  const all = [...items, restored];
  await saveItems(all);
  // Its notice on this phone follows it to the new id
  const notices = await loadNotices();
  if (notices[item.id] !== undefined) {
    await saveNotices({ ...notices, [restored.id]: notices[item.id] }).catch(() => {});
  }
  await rescheduleAllNotifications(all);

  await enqueueUpsert(restored.id);
  syncInBackground();
  notifyItemsChanged();

  return deriveItem(restored);
}

// ─── Backup files (domain/backup/backup.ts) ─────────────────────────────────

/** The whole list as a backup file's contents. */
export async function exportBackup(): Promise<string> {
  return toBackup(await loadItems(), new Date().toISOString());
}

/**
 * Read a backup file and work out what restoring it would add. Changes
 * nothing. Throws BackupError, with a plain message, for a file that isn't a
 * backup. Pass the returned backup to applyRestore.
 */
export async function previewRestore(raw: string): Promise<{ backup: SinceItem[]; message: string | null }> {
  const backup = readBackup(raw);
  const plan = planRestore(await loadItems(), backup, generateId, new Date().toISOString());
  return { backup, message: describeRestore(plan) };
}

/**
 * Add what's in a backup and missing here: new items, and missing entries on
 * items already here. Never replaces anything. Worked out again against the
 * list as it is now, in case it changed while the preview was showing.
 * Recorded for sync like any change: new items whole, existing items by
 * their added entries only.
 */
export async function applyRestore(backup: SinceItem[]): Promise<void> {
  const items = await loadItems();
  const plan = planRestore(items, backup, generateId, new Date().toISOString());
  const changed = new Map(plan.extended.map((x) => [x.item.id, x.item]));
  const all = [...items.map((i) => changed.get(i.id) ?? i), ...plan.added];
  await saveItems(all);
  await rescheduleAllNotifications(all);

  for (const item of plan.added) await enqueueUpsert(item.id);
  for (const { item, entryIds } of plan.extended) {
    for (const entryId of entryIds) await enqueueEntryUpsert({ itemId: item.id, entryId });
  }
  syncInBackground();
  notifyItemsChanged();
}

/** Change the time of day reminders go out, and move every scheduled one to it. */
export async function setReminderTime(time: ReminderTime): Promise<void> {
  await saveReminderTime(time);
  await rescheduleAllNotifications(await loadItems());
}

/** Turn the monthly summary on or off (notifications/monthAhead.ts), on this phone. */
export async function setMonthAhead(on: boolean): Promise<void> {
  await saveMonthAhead(on);
  await rescheduleAllNotifications(await loadItems());
}

/** Reschedule every reminder (after "Remind me about this" changes). */
export async function refreshReminders(): Promise<void> {
  await rescheduleAllNotifications(await loadItems());
}
