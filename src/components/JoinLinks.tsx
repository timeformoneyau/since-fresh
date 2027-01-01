import { useEffect } from 'react';
import { Linking } from 'react-native';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootStackParamList } from '../types';
import { isCloudSyncConfigured } from '../lib/supabase';
import { getSignedInUser } from '../domain/auth/service';
import { getHouseholdState } from '../domain/household/service';
import { codeFromLink } from '../domain/household/joinLink';
import { useToast } from './Toast';

// Outside the component: signing in replaces the whole screen tree, and the
// link that opened the app is still reported afterwards
let openedWith: string | null = null;
let waiting: string | null = null;

/** For tests: forget links already handled. */
export function resetJoinLinks(): void {
  openedWith = null;
  waiting = null;
}

/**
 * Opens the Join screen, code filled in, from an invite link
 * (household/joinLink.ts). Signed out, it asks for that first and opens the
 * screen afterwards. Nothing is joined without a tap there. Renders nothing.
 */
export default function JoinLinks({
  navigation,
}: {
  navigation: NavigationContainerRefWithCurrent<RootStackParamList>;
}) {
  const showToast = useToast();

  useEffect(() => {
    if (!isCloudSyncConfigured()) return;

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

    function receive(url: string | null) {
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
