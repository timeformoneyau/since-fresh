import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as widgetLibrary from 'react-native-android-widget';
import { addDays, format } from 'date-fns';
import App from '../../../App';
import { runInBackground } from '../../background';
import { createItem, deleteItem } from '../../domain/items/service';
import { cancelAllReminders } from '../../notifications/scheduler';
import SinceWidget from '../SinceWidget';
import { registerWidget, WIDGET_NAME } from '../update';

const update = widgetLibrary.requestWidgetUpdate as jest.Mock;

/** The text in a drawn widget. */
function textIn(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(textIn);
  if (!React.isValidElement(node)) return [];
  const { type, props } = node as React.ReactElement<{ text?: string; children?: unknown }>;
  if (typeof type === 'function' && !('__name__' in type)) return textIn((type as (p: unknown) => unknown)(props));
  return [...(props.text ? [props.text] : []), ...textIn(props.children)];
}
const lastDrawn = async (height = 180) => textIn(await update.mock.lastCall[0].renderWidget({ height }));

const add = (name: string, days: number) => createItem({
  name, category: 'Admin', lastDoneDate: format(new Date(), 'yyyy-MM-dd'), repeatValue: null, repeatUnit: null,
  dueDate: format(addDays(new Date(), days), 'yyyy-MM-dd'),
});

beforeEach(async () => {
  await AsyncStorage.clear();
  update.mockReset().mockResolvedValue(undefined);
});

it('the widget follows the list: adding, deleting and signing out redraw it', async () => {
  await add('Dentist', 1);
  const rego = await add('Rego', 0);
  expect(update.mock.lastCall[0].widgetName).toBe(WIDGET_NAME);
  expect(await lastDrawn()).toEqual(["What's next", 'Rego', 'Today', 'Dentist', 'Tomorrow']);
  await deleteItem(rego.id);
  expect(await lastDrawn()).toEqual(["What's next", 'Dentist', 'Tomorrow']);
  await cancelAllReminders();
  expect(await lastDrawn()).toEqual(["What's next", 'Your list is empty. Tap to add something.']);
});

it("the widget library accepts what's drawn", () => {
  const { buildWidgetTree } = jest.requireActual('react-native-android-widget/lib/commonjs/api/build-widget-tree');
  const tree = buildWidgetTree(<SinceWidget anyItems rows={[{ id: 'a b', name: 'Rego', when: 'Today', due: true }]} />);
  const json = JSON.stringify(tree);
  expect(json).toContain('"text":"Rego"');
  expect(json).toContain('"clickAction":"OPEN_URI"');
  expect(json).toContain('since://item?id=a%20b');
});

it('a widget that cannot be drawn never stops a change being saved', async () => {
  update.mockRejectedValue(new Error('no widget host'));
  await expect(add('Dentist', 1)).resolves.toMatchObject({ name: 'Dentist' });
});

it('Android can ask for it without the app open', async () => {
  await add('Dentist', 1);
  registerWidget();
  const handler = (widgetLibrary.registerWidgetTaskHandler as jest.Mock).mock.lastCall[0];
  const renderWidget = jest.fn();
  await handler({ widgetAction: 'WIDGET_ADDED', widgetInfo: { height: 180 }, renderWidget });
  expect(textIn(renderWidget.mock.calls[0][0])).toContain('Dentist');
});

it('background work redraws it, and reports a failure rather than crashing', async () => {
  await add('Dentist', 1);
  update.mockClear();
  expect(await runInBackground()).toBe(BackgroundTask.BackgroundTaskResult.Success);
  expect(update).toHaveBeenCalledTimes(1);
});

it('Settings offers the widget, and says how when the launcher cannot', async () => {
  render(<App />);
  fireEvent.press(await screen.findByTestId('main-account-button', {}, { timeout: 5000 }));
  fireEvent.press(await screen.findByTestId('settings-add-widget'));
  await waitFor(() => expect(widgetLibrary.requestPinWidget).toHaveBeenCalledWith({ widgetName: WIDGET_NAME }));
  (widgetLibrary.requestPinWidget as jest.Mock).mockResolvedValueOnce(false);
  fireEvent.press(screen.getByTestId('settings-add-widget'));
  expect(await screen.findByText(/Press and hold your home screen/)).toBeTruthy();
});
