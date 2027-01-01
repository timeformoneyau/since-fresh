import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, subDays } from 'date-fns';
import App from '../../../App';
import { addHistoryEntry, createItem, getDerivedItemById } from '../../domain/items/service';

const ago = (n: number) => format(subDays(new Date(), n), 'yyyy-MM-dd');

beforeEach(() => AsyncStorage.clear());

/** Set to monthly, done about every nine weeks. */
async function open() {
  const { id } = await createItem({ name: 'Filter', category: 'Household', lastDoneDate: ago(199), repeatValue: 1, repeatUnit: 'months' });
  for (const d of [136, 73, 10]) await addHistoryEntry(id, ago(d));
  render(<App />);
  fireEvent.press(await screen.findByTestId('item-Filter-history', {}, { timeout: 5000 }));
  return id;
}

it('offers the gap it is really done at; Change it does, and can be undone', async () => {
  const id = await open();
  expect(await screen.findByTestId('detail-interval')).toHaveTextContent(/about every 9 weeks. It's set to every month./);
  fireEvent.press(screen.getByTestId('interval-change'));
  await waitFor(async () => expect(await getDerivedItemById(id)).toMatchObject({ repeatValue: 9, repeatUnit: 'weeks' }));
  await waitFor(() => expect(screen.queryByTestId('detail-interval')).toBeNull());
  fireEvent.press(await screen.findByText('Undo'));
  await waitFor(async () => expect(await getDerivedItemById(id)).toMatchObject({ repeatValue: 1, repeatUnit: 'months' }));
});

it('Keep it leaves the repeat alone and is not asked again', async () => {
  const id = await open();
  fireEvent.press(await screen.findByTestId('interval-keep'));
  await waitFor(() => expect(screen.queryByTestId('detail-interval')).toBeNull());
  expect(await getDerivedItemById(id)).toMatchObject({ repeatValue: 1, repeatUnit: 'months' });
  fireEvent.press(screen.getByTestId('detail-back'));
  fireEvent.press(await screen.findByTestId('item-Filter-history'));
  await screen.findByTestId('detail-status-card');
  expect(screen.queryByTestId('detail-interval')).toBeNull();
});
