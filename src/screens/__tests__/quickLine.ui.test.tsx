import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addMonths, format, subDays } from 'date-fns';
import App from '../../../App';
import { getDerivedItems } from '../../domain/items/service';

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');

beforeEach(() => AsyncStorage.clear());

async function say(line: string) {
  render(<App />);
  fireEvent.press(await screen.findByTestId('main-add-button', {}, { timeout: 5000 }));
  fireEvent.press(await screen.findByTestId('add-quick-open'));
  fireEvent.changeText(screen.getByTestId('add-quick-input'), line);
  fireEvent.press(screen.getByTestId('add-quick-fill'));
}

const save = async () => {
  fireEvent.press(screen.getByTestId('add-save-button'));
  await waitFor(async () => expect(await getDerivedItems()).toHaveLength(1));
  return (await getDerivedItems())[0];
};

it('fills in the form to check; nothing is saved until Track this', async () => {
  await say('dentist every 5 months, last went 10 days ago');
  expect(screen.getByTestId('add-name-input').props.value).toBe('Dentist');
  // Not the usual 6 months for a dentist: what was said wins
  expect(screen.getByTestId('add-repeat-value')).toHaveTextContent('5');
  expect(screen.getByTestId('add-quick-help')).toHaveTextContent(/Check it, then save/);
  expect(await getDerivedItems()).toEqual([]);
  expect(await save()).toMatchObject({
    name: 'Dentist', category: 'Health', repeatValue: 5, repeatUnit: 'months', lastDoneDate: ymd(subDays(new Date(), 10)),
  });
});

it('something coming up opens on its due date, and can be said again', async () => {
  await say('cancel Audible trial in 2 months');
  fireEvent.changeText(screen.getByTestId('add-quick-input'), 'cancel Audible trial in 3 months');
  fireEvent.press(screen.getByTestId('add-quick-fill'));
  expect(await save()).toMatchObject({
    name: 'Cancel Audible trial', dueDate: ymd(addMonths(new Date(), 3)), repeatValue: null, history: [],
  });
});

it('a line with no name says what to do and leaves the form alone', async () => {
  await say('every week');
  expect(screen.getByTestId('add-quick-help')).toHaveTextContent(/Start with what it is/);
  expect(screen.getByTestId('add-name-input').props.value).toBe('');
});
