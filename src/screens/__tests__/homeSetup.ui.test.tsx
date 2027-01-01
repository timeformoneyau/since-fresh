import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../../../App';
import { loadItems } from '../../domain/items/storage';
import { createItem } from '../../domain/items/service';
import { ROUGH_NOTE } from '../../domain/setup/jobs';
import { todayString } from '../../utils/dateUtils';

beforeEach(() => AsyncStorage.clear());

async function openFromEmpty() {
  render(<App />);
  fireEvent.press(await screen.findByTestId('empty-setup-button', {}, { timeout: 5000 }));
  await screen.findByTestId('home-setup-screen');
}

it('adds the ticked jobs at once, with rough dates marked as rough', async () => {
  await openFromEmpty();
  expect(screen.getByTestId('setup-add-button')).toBeDisabled();
  fireEvent.press(screen.getByTestId('setup-Gutters'));
  fireEvent.press(screen.getByTestId('setup-Dentist'));
  fireEvent.press(screen.getByTestId('setup-Dentist-this-month'));
  fireEvent.press(screen.getByTestId('setup-Eye test'));
  fireEvent.press(screen.getByTestId('setup-Eye test')); // and unticked
  expect(screen.getByText('Add 2 things')).toBeTruthy();
  fireEvent.press(screen.getByTestId('setup-add-button'));

  expect(await screen.findByTestId('item-Gutters')).toBeTruthy();
  const items = await loadItems();
  expect(items.map((i) => i.name).sort()).toEqual(['Dentist', 'Gutters']);
  for (const i of items) expect(i.history).toEqual([expect.objectContaining({ date: i.lastDoneDate, note: ROUGH_NOTE })]);
  const queue = await AsyncStorage.getItem('@since_sync_queue_v1');
  for (const i of items) expect(queue).toContain(i.id);
});

it('a job with a due date waits for the date', async () => {
  await openFromEmpty();
  fireEvent.press(screen.getByTestId('setup-Passport'));
  expect(screen.getByTestId('setup-hint')).toHaveTextContent('Passport needs a due date.');
  expect(screen.getByTestId('setup-add-button')).toBeDisabled();
  fireEvent.press(screen.getByTestId('setup-Passport-due'));
  fireEvent.press(await screen.findByTestId('date-picker-done'));
  fireEvent.press(screen.getByTestId('setup-add-button'));
  await screen.findByTestId('item-Passport');
  expect((await loadItems())[0]).toMatchObject({ dueDate: todayString(), history: [], repeatValue: null });
});

it('is offered under a short list, without what is already there', async () => {
  await createItem({ name: 'Gutters', category: 'Household', lastDoneDate: todayString(), repeatValue: 12, repeatUnit: 'months' });
  render(<App />);
  fireEvent.press(await screen.findByTestId('main-setup-button', {}, { timeout: 5000 }));
  await screen.findByTestId('home-setup-screen');
  expect(screen.queryByTestId('setup-Gutters')).toBeNull();
  expect(screen.getByTestId('setup-Dentist')).toBeTruthy();
});
