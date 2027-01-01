import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { addDays, addMonths, format, startOfMonth } from 'date-fns';
import App from '../../../App';
import { createItem } from '../../domain/items/service';
import { useScheduledStore, scheduled } from '../../notifications/__tests__/scheduled';

const today = new Date();
const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const add = (name: string, due: Date) =>
  createItem({ name, category: 'Admin', lastDoneDate: ymd(today), repeatValue: null, repeatUnit: null, dueDate: ymd(due) });
const month = () => scheduled().filter((s) => s.identifier.includes('_month_'));

beforeEach(async () => {
  await AsyncStorage.clear();
  useScheduledStore();
});

it('shows what is due now and soon, and the monthly summary can be turned on and off', async () => {
  await add('Overdue thing', addDays(today, -3));
  await add('Soon thing', addDays(today, 12));
  await add('Next month thing', addDays(startOfMonth(addMonths(today, 1)), 20));
  await add('Far thing', addDays(today, 200));
  render(<App />);
  fireEvent.press(await screen.findByTestId('main-month-button', {}, { timeout: 5000 }));
  expect(await screen.findByTestId('month-now')).toHaveTextContent(/Overdue thing/);
  expect(screen.getByTestId('month-soon')).toHaveTextContent(/Soon thingDue in 12 days/);
  expect(screen.queryByTestId('month-Far thing')).toBeNull();

  expect(month()).toEqual([]);
  fireEvent(screen.getByTestId('month-ahead-switch'), 'valueChange', true);
  await waitFor(() => expect(month().some((m) => m.body.includes('Next month thing'))).toBe(true));
  fireEvent(screen.getByTestId('month-ahead-switch'), 'valueChange', false);
  await waitFor(() => expect(month()).toEqual([]));
});

it('tapping the summary opens the screen', async () => {
  await add('Soon thing', addDays(today, 12));
  (Notifications.getLastNotificationResponse as jest.Mock).mockReturnValueOnce({
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
    notification: { request: { identifier: 'since_month_x', content: { data: { opens: 'month-ahead' } } } },
  });
  render(<App />);
  expect(await screen.findByTestId('month-ahead-screen', {}, { timeout: 5000 })).toBeTruthy();
});
