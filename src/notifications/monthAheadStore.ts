/** Whether the month-ahead summary is on (monthAhead.ts), on this phone only. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseMonthAhead, serializeMonthAhead } from './monthAhead';

export const MONTH_AHEAD_KEY = '@since_month_ahead_v1';

export async function loadMonthAhead(): Promise<boolean> {
  try {
    return parseMonthAhead(await AsyncStorage.getItem(MONTH_AHEAD_KEY));
  } catch {
    return false;
  }
}

export async function saveMonthAhead(on: boolean): Promise<void> {
  await AsyncStorage.setItem(MONTH_AHEAD_KEY, serializeMonthAhead(on));
}
