import { useEffect } from 'react';
import { Linking } from 'react-native';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootStackParamList } from '../types';
import { isCloudSyncConfigured } from '../lib/supabase';
import { getSignedInUser } from '../domain/auth/service';
import { getHouseholdState } from '../domain/household/service';
import { itemFromLink } from '../domain/links';
import { codeFromLink } from '../domain/household/joinLink';
import { useToast } from './Toast';

// Outside the component: signing in replaces the whole screen tree, and the
// link that opened the app is still reported afterwards
let openedWith: string | null = null;
let waiting: string | null = null;

/** For tests: forget links already handled. */
export function resetLinks(): void {
  openedWith = null;
  waiting = null;
}

/**
 * Acts on links that open Since (domain/links.ts). An item link, from the
 * widget, opens that item. An invite link opens the Join screen, code filled in
 * (household/joinLink.ts): signed out, it asks for that first and opens the
 * screen afterwards. Nothing is joined without a tap there. Renders nothing.
 */
export default function Links({
  navigation,
}: {
  navigation: NavigationContainerRefWithCurrent<RootStackParamList>;
}) {
  const showToast = useToast();

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function go() {
      const code = waiting;
      if (!code) return;
      if (!navigation.isReady()) {
        // The link arrived before the first screen did
        retry = setTimeout(go, 100);
        return;
      }
      if (!(await getSignedInUser().catch(() => null))) {
        navigation.navigate('SignIn');
        showToast({ message: 'Sign in first, then you can join the household' });
        return;
      }
      if (waiting !== code) return; // handled meanwhile
      waiting = null;
      if ((await getHouseholdState()).household) {
        navigation.navigate('Account');
        showToast({ message: "You're already in a household. Leave it first to join another." });
        return;
      }
      navigation.navigate('HouseholdSetup', { mode: 'join', code });
    }

    function openItem(itemId: string) {
      if (navigation.isReady()) navigation.navigate('Detail', { itemId });
      else retry = setTimeout(() => openItem(itemId), 100);
    }

    function receive(url: string | null) {
      const itemId = itemFromLink(url);
      if (itemId) {
        openItem(itemId);
        return;
      }
      if (!isCloudSyncConfigured()) return;
      const code = codeFromLink(url);
      if (!code) return;
      waiting = code;
      void go();
    }

    Linking.getInitialURL()
      .then((url) => {
        if (url && url !== openedWith) {
          openedWith = url;
          receive(url);
        } else {
          // Back from signing in
          void getSignedInUser().then((user) => { if (user) void go(); }).catch(() => {});
        }
      })
      .catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => receive(url));
    return () => {
      clearTimeout(retry);
      subscription.remove();
    };
  }, [navigation, showToast]);

  return null;
}
