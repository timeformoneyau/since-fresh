import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootStackParamList } from '../types';
import { markDoneFromReminder, undoMarkDone } from '../domain/items/service';
import { ACTION_DONE, ACTION_NOT_YET, readTarget } from '../notifications/actions';
import { OPEN_MONTH } from '../notifications/monthAhead';
import { useToast } from './Toast';

/**
 * Acts on a tapped reminder: "Done" records it (with Undo), "Not yet" opens
 * the item with the snooze choices showing, and the reminder itself opens the
 * item. Renders nothing.
 *
 * Mount it only once startup has finished, so a tap that opened the app is
 * applied to the right account's list and startup can't put back old reminders.
 */
export default function ReminderResponses({
  navigation,
}: {
  navigation: NavigationContainerRefWithCurrent<RootStackParamList>;
}) {
  const showToast = useToast();
  // One at a time: each Done reads and saves the whole list
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    async function handle(response: Notifications.NotificationResponse) {
      const { identifier, content } = response.notification.request;
      // Android leaves the reminder showing after a button is tapped
      await Notifications.dismissNotificationAsync(identifier).catch(() => {});
      const target = readTarget(content.data);
      if (!target) {
        if (content.data?.opens === OPEN_MONTH && navigation.isReady()) navigation.navigate('MonthAhead');
        return;
      }
      const { itemId, dueOn } = target;

      if (response.actionIdentifier === ACTION_NOT_YET) {
        open(itemId, true);
        return;
      }
      if (response.actionIdentifier !== ACTION_DONE) {
        open(itemId, false);
        return;
      }

      const result = await markDoneFromReminder(itemId, dueOn);
      if (result.outcome === 'gone') {
        showToast({ message: "That's no longer on your list" });
        return;
      }
      const { name } = result.item;
      if (result.outcome === 'already') {
        showToast({ message: `${name} is already marked as done today` });
        return;
      }
      if (result.outcome === 'changed') {
        open(itemId, false);
        showToast({ message: `${name} has changed since that reminder, so it wasn't marked as done` });
        return;
      }
      leaveEditing(itemId);
      const { entryId, previousLastDoneDate, previousDueDate } = result;
      showToast({
        message: `${name} marked as done`,
        actionLabel: 'Undo',
        onAction: async () => {
          try {
            await undoMarkDone(itemId, entryId, previousLastDoneDate, previousDueDate);
          } catch {
            showToast({ message: "Couldn't undo. Please try again." });
          }
        },
      });
    }

    function open(itemId: string, snooze: boolean) {
      if (navigation.isReady()) navigation.navigate('Detail', { itemId, ...(snooze ? { snooze } : {}) });
    }

    /** An edit form open on this item still holds the old date; saving it would undo the Done. */
    function leaveEditing(itemId: string) {
      if (!navigation.isReady()) return;
      const route = navigation.getCurrentRoute();
      if (route?.name !== 'Edit' && route?.name !== 'EditEntry') return;
      if ((route.params as { itemId?: string } | undefined)?.itemId !== itemId) return;
      navigation.reset({ index: 1, routes: [{ name: 'Main' }, { name: 'Detail', params: { itemId } }] });
    }

    function enqueue(response: Notifications.NotificationResponse) {
      // Handled from here on, so it isn't picked up again next time
      try { Notifications.clearLastNotificationResponse(); } catch { /* not available: markDoneFromReminder won't record twice */ }
      queue.current = queue.current
        .then(() => handle(response))
        .catch(() => showToast({ message: "Couldn't save that. Please try again." }));
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(enqueue);
    // The tap that opened the app happened before anything could listen for it
    let last: Notifications.NotificationResponse | null = null;
    try { last = Notifications.getLastNotificationResponse(); } catch { /* not available */ }
    if (last) enqueue(last);
    return () => subscription.remove();
  }, [navigation, showToast]);

  return null;
}
