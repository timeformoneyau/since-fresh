/**
 * Links that open Since: since://item?id=… (the widget) and since://join?code=…
 * (household/joinLink.ts). Pure except for the scheme, which is the preview
 * app's own there, so the two apps on one phone never open each other.
 */

import Constants from 'expo-constants';

const configured = Constants.expoConfig?.scheme;
export const SCHEME = typeof configured === 'string' ? configured : 'since';

export const itemLink = (itemId: string): string => `${SCHEME}://item?id=${encodeURIComponent(itemId)}`;

/** The item id in an item link, or null for any other link. */
export function itemFromLink(url: string | null): string | null {
  const m = /^[a-z-]+:\/\/\/?item\?id=([^&#]+)/i.exec(url ?? '');
  try {
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}
