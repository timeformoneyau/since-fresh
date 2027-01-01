/**
 * Details (migration 008) on a project whose database doesn't have the column
 * yet. The rest of the item syncs; its details stay on this phone and the
 * item's id is remembered, so they're sent once the column exists.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireSupabase } from '../../lib/supabase';
import { isDetailsColumnMissing } from './details';

const KEY = '@since_details_unsent_v1';

export async function loadUnsentDetails(): Promise<string[]> {
  try {
    const ids: unknown = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return Array.isArray(ids) ? ids.filter((i): i is string => typeof i === 'string') : [];
  } catch {
    return [];
  }
}

export async function rememberUnsentDetails(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify([...new Set([...(await loadUnsentDetails()), ...ids])]));
}

export async function forgetUnsentDetails(ids?: string[]): Promise<void> {
  const left = ids ? (await loadUnsentDetails()).filter((i) => !ids.includes(i)) : [];
  if (left.length > 0) await AsyncStorage.setItem(KEY, JSON.stringify(left));
  else await AsyncStorage.removeItem(KEY);
}

/** Items whose details can be sent now; empty while the column is still missing. */
export async function detailsReadyToSend(): Promise<string[]> {
  const ids = await loadUnsentDetails();
  if (ids.length === 0) return [];
  const { error } = await requireSupabase().from('items').select('details').limit(1);
  if (!error) return ids;
  if (isDetailsColumnMissing(error)) return [];
  throw error;
}
