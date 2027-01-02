/**
 * Background work: every few hours Android may start Since without showing it,
 * to sync (so a shared item added on another phone gets its reminders here
 * without opening the app) and redraw the widget. Android decides exactly
 * when, and puts it off on a low battery.
 */

import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { isCloudSyncConfigured } from './lib/supabase';
import { loadItems } from './domain/items/storage';
import { syncNow } from './domain/sync/engine';
import { refreshWidget } from './widget/update';

export const BACKGROUND_SYNC = 'since-background-sync';
const EVERY_MINUTES = 3 * 60;

/** Signed out, syncNow does nothing. A sync also re-plans this phone's reminders. */
export async function runInBackground(): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    if (isCloudSyncConfigured()) await syncNow();
    await refreshWidget(await loadItems());
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}

/** Call once as the app's code loads (index.ts), before Android runs it. */
export function defineBackgroundWork(): void {
  TaskManager.defineTask(BACKGROUND_SYNC, runInBackground);
}

/** Ask Android to run it from now on. Kept across restarts; asking again is harmless. */
export async function scheduleBackgroundWork(): Promise<void> {
  if (!isCloudSyncConfigured()) return; // the widget has its own hourly update
  await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC, { minimumInterval: EVERY_MINUTES });
}
