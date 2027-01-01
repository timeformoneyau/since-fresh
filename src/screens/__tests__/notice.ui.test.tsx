import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, format } from 'date-fns';
import App from '../../../App';
import { createItem, deleteItem, getDerivedItemById, restoreDeletedItem, setNotice } from '../../domain/items/service';
import { loadItems } from '../../domain/items/storage';
import { useScheduledStore, scheduled } from '../../notifications/__tests__/scheduled';

const today = new Date();
const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const due = addDays(today, 300);

beforeEach(async () => {
  await AsyncStorage.clear();
  useScheduledStore();
});

const passport = () =>
  createItem({ name: 'Passport', category: 'Admin', lastDoneDate: ymd(today), repeatValue: null, repeatUnit: null, dueDate: ymd(due) });
const first = () => scheduled().find((s) => s.identifier.endsWith('_coming_up'));

it('choosing a longer notice moves the first reminder, on this phone only', async () => {
  await passport();
  const stored = await loadItems();
  const queue = await AsyncStorage.getItem('@since_sync_queue_v1');
  render(<App />);
  fireEvent.press(await screen.findByTestId('item-Passport-history', {}, { timeout: 5000 }));
  expect(await screen.findByTestId('detail-notice-value')).toHaveTextContent('1 month before');
  fireEvent.press(screen.getByTestId('detail-notice-button'));
  fireEvent.press(screen.getByTestId('notice-180'));
  await waitFor(() => expect(screen.getByTestId('detail-notice-value')).toHaveTextContent('6 months before'));
  expect(ymd(first()!.date)).toBe(ymd(addDays(due, -180)));
  // The item and the sync queue are untouched
  expect(await loadItems()).toEqual(stored);
  expect(await AsyncStorage.getItem('@since_sync_queue_v1')).toBe(queue);

  fireEvent.press(screen.getByTestId('detail-notice-button'));
  fireEvent.press(screen.getByTestId('notice-usual'));
  await waitFor(() => expect(screen.getByTestId('detail-notice-value')).toHaveTextContent('1 month before'));
  expect(ymd(first()!.date)).toBe(ymd(addDays(due, -30)));
});

it('"On the day" sends nothing ahead', async () => {
  const { id } = await passport();
  await setNotice(id, 0);
  expect(first()).toBeUndefined();
  expect(scheduled().some((s) => s.identifier.endsWith('_due'))).toBe(true);
});

it('deleting and undoing keeps the choice', async () => {
  const { id } = await passport();
  await setNotice(id, 90);
  const back = await restoreDeletedItem((await deleteItem(id))!);
  expect((await getDerivedItemById(back.id))!.noticeDays).toBe(90);
  expect(ymd(first()!.date)).toBe(ymd(addDays(due, -90)));
});
