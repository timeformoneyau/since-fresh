/** Repeat suggestions turned down (rules.ts), kept on this phone only. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SinceItem } from '../../types';
import { keptKey, parseKept, serializeKept, suggestInterval, type Interval } from './rules';

const KEY = '@since_interval_kept_v1';

const load = async () => parseKept(await AsyncStorage.getItem(KEY).catch(() => null));

/** The suggestion to show for an item, unless it was turned down. */
export async function intervalSuggestion(item: SinceItem): Promise<Interval | null> {
  const suggestion = suggestInterval(item);
  return suggestion && (await load())[item.id] !== keptKey(suggestion) ? suggestion : null;
}

/** "Keep it as it is": don't offer this one again. */
export async function keepInterval(itemId: string, suggestion: Interval): Promise<void> {
  await AsyncStorage.setItem(KEY, serializeKept({ ...(await load()), [itemId]: keptKey(suggestion) }));
}
