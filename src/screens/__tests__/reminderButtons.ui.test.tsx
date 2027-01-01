import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { format, subDays } from 'date-fns';
import App from '../../../App';
import { createItem, getDerivedItemById, markItemDone } from '../../domain/items/service';

const today = new Date();
const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const dueOn = ymd(subDays(today, 10));
const SLOW = { timeout: 5000 };

const mock = (fn: unknown) => fn as jest.Mock;
const tap = (actionIdentifier: string, data: unknown) => ({
  actionIdentifier,
  notification: { request: { identifier: 'since_x_due', content: { data } } },
});

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mock(Notifications.getLastNotificationResponse).mockReturnValue(null);
});

const seed = () =>
  createItem({ name: 'Gutters', category: 'Household', lastDoneDate: ymd(subDays(today, 40)), repeatValue: 30, repeatUnit: 'days' });

/** The tap that opened the app. */
function openedBy(response: unknown) {
  mock(Notifications.getLastNotificationResponse).mockReturnValueOnce(response);
  render(<App />);
}

/** A tap while the app is already open. */
async function tapWhileOpen(response: unknown) {
  await waitFor(() => expect(Notifications.addNotificationResponseReceivedListener).toHaveBeenCalled(), SLOW);
  const listener = mock(Notifications.addNotificationResponseReceivedListener).mock.calls.at(-1)[0];
  await act(async () => { listener(response); });
}

it('Done opens the app, records it, clears the reminder and offers Undo', async () => {
  const { id } = await seed();
  openedBy(tap('done', { itemId: id, dueOn }));
  expect(await screen.findByText('Gutters marked as done', {}, SLOW)).toBeTruthy();
  expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('since_x_due');
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  expect((await getDerivedItemById(id))!.lastDoneDate).toBe(ymd(today));

  fireEvent.press(screen.getByTestId('toast-action'));
  await waitFor(async () => expect((await getDerivedItemById(id))!.history).toHaveLength(1));
});

it('Not yet opens the item with the snooze choices showing', async () => {
  const { id } = await seed();
  openedBy(tap('not_yet', { itemId: id, dueOn }));
  fireEvent.press(await screen.findByTestId('snooze-1-week', {}, SLOW));
  expect(await screen.findByTestId('detail-snoozed')).toBeTruthy();
  expect((await getDerivedItemById(id))!.history).toHaveLength(1);
});

it('tapping the reminder itself opens the item and records nothing', async () => {
  const { id } = await seed();
  openedBy(tap(Notifications.DEFAULT_ACTION_IDENTIFIER, { itemId: id, dueOn }));
  expect(await screen.findByTestId('detail-not-yet-button', {}, SLOW)).toBeTruthy();
  expect((await getDerivedItemById(id))!.history).toHaveLength(1);
});

it('an out-of-date reminder opens the item and says nothing was recorded', async () => {
  const { id } = await seed();
  await markItemDone(id, ymd(subDays(today, 2)));
  openedBy(tap('done', { itemId: id, dueOn }));
  expect(await screen.findByText(/has changed since that reminder/, {}, SLOW)).toBeTruthy();
  expect(await screen.findByTestId('detail-status-card')).toBeTruthy();
  expect((await getDerivedItemById(id))!.history).toHaveLength(2);
});

it('Done while the item is open updates what it shows', async () => {
  const { id } = await seed();
  render(<App />);
  fireEvent.press(await screen.findByTestId('item-Gutters-history', {}, SLOW));
  expect(await screen.findByText('Overdue by 10 days')).toBeTruthy();
  await tapWhileOpen(tap('done', { itemId: id, dueOn }));
  await waitFor(() => expect(screen.queryByText('Overdue by 10 days')).toBeNull());
  expect(screen.getByTestId('history-entry-1')).toBeTruthy();
});

it('Done while that item is being edited leaves the form, so saving cannot put the old date back', async () => {
  const { id } = await seed();
  render(<App />);
  fireEvent.press(await screen.findByTestId('item-Gutters-history', {}, SLOW));
  fireEvent.press(await screen.findByTestId('detail-edit-button'));
  expect(await screen.findByTestId('edit-save-button')).toBeTruthy();
  await tapWhileOpen(tap('done', { itemId: id, dueOn }));
  await waitFor(() => expect(screen.queryByTestId('edit-save-button')).toBeNull());
  expect(await screen.findByTestId('detail-status-card')).toBeTruthy();
  expect((await getDerivedItemById(id))!.lastDoneDate).toBe(ymd(today));
});

it('a grouped notice just opens the app', async () => {
  await seed();
  openedBy(tap(Notifications.DEFAULT_ACTION_IDENTIFIER, {}));
  expect(await screen.findByTestId('item-Gutters', {}, SLOW)).toBeTruthy();
  expect(screen.queryByTestId('detail-status-card')).toBeNull();
});

it('registers the buttons before scheduling, and schedules reminders with them', async () => {
  const { id } = await createItem({
    name: 'Filter', category: 'Household', lastDoneDate: ymd(today), repeatValue: 30, repeatUnit: 'days',
  });
  mock(Notifications.scheduleNotificationAsync).mockClear();
  render(<App />);
  await waitFor(() => expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled(), SLOW);
  const registered = mock(Notifications.setNotificationCategoryAsync).mock;
  expect(registered.calls.map((c: unknown[]) => c[0])).toEqual(['since_coming_up', 'since_due']);
  expect(registered.calls[1][1].map((a: { buttonTitle: string }) => a.buttonTitle)).toEqual(['Done', 'Not yet']);
  const schedule = mock(Notifications.scheduleNotificationAsync).mock;
  expect(registered.invocationCallOrder[1]).toBeLessThan(schedule.invocationCallOrder[0]);
  const due = schedule.calls.map((c: any[]) => c[0]).find((r: any) => r.identifier.endsWith('_due'));
  expect(due.content).toMatchObject({ categoryIdentifier: 'since_due', data: { itemId: id } });
});
