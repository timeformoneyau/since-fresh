/** Draws the home-screen widget, when Android asks and whenever the list changes. Android only. */

import React from 'react';
import { Platform } from 'react-native';
import type { WidgetInfo } from 'react-native-android-widget';
import type { SinceItem } from '../types';
import { loadItems } from '../domain/items/storage';
import { loadHouseholdState } from '../domain/household/store';
import { isMuted } from '../domain/household/rules';
import { rowsThatFit, widgetRows } from './rows';

/** As in app.json (plugins). */
export const WIDGET_NAME = 'SinceNext';

// Loaded when used: the library has no iOS side
const library = () => require('react-native-android-widget') as typeof import('react-native-android-widget');

async function draw(items: SinceItem[], { height }: Pick<WidgetInfo, 'height'>) {
  const SinceWidget = (require('./SinceWidget') as typeof import('./SinceWidget')).default;
  const household = await loadHouseholdState();
  const mine = items.filter((i) => !isMuted(i, household));
  return <SinceWidget rows={widgetRows(mine, new Date(), household.userId, rowsThatFit(height))} anyItems={items.length > 0} />;
}

/** Redraw the widget, if it's on the home screen. Never fails: a stale widget mustn't stop a save. */
export async function refreshWidget(items: SinceItem[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await library().requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: (info) => draw(items, info) });
  } catch {
    // The next change or Android's own hourly update draws it
  }
}

/** Android's own prompt to put the widget on the home screen. False where the launcher can't. */
export async function offerWidget(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return library().requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => false);
}

/** Call once as the app's code loads (index.ts): Android may start it just to draw the widget. */
export function registerWidget(): void {
  if (Platform.OS !== 'android') return;
  library().registerWidgetTaskHandler(async ({ widgetAction, widgetInfo, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
    renderWidget(await draw(await loadItems(), widgetInfo));
  });
}
