/**
 * Notice choices, kept on this phone only (rules.ts). A separate key from
 * the list, so items and their stored shape are untouched, and an older build
 * simply never reads it.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseNotices, serializeNotices, type Notices } from './rules';

export const NOTICES_KEY = '@since_notices_v1';

export async function loadNotices(): Promise<Notices> {
  try {
    return parseNotices(await AsyncStorage.getItem(NOTICES_KEY));
  } catch {
    return {};
  }
}

export async function saveNotices(notices: Notices): Promise<void> {
  await AsyncStorage.setItem(NOTICES_KEY, serializeNotices(notices));
}
