import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../../../../App';
import { createItem, getDerivedItemById, updateItem } from '../service';
import { cloudLoadItems, cloudUpsertMany, type ItemRow } from '../cloudStorage';
import { detailsReadyToSend, loadUnsentDetails } from '../detailsSync';
import { loadQueue } from '../../sync/queue';
import { requireSupabase } from '../../../lib/supabase';

jest.mock('../../../lib/supabase', () => ({ ...jest.requireActual('../../../lib/supabase'), requireSupabase: jest.fn() }));

const filter = () =>
  createItem({ name: 'Air filter', category: 'Household', lastDoneDate: '2026-09-01', repeatValue: 3, repeatUnit: 'months' });

beforeEach(() => AsyncStorage.clear());

it('details are added, shown, changed and cleared from the item screen', async () => {
  const { id } = await filter();
  render(<App />);
  fireEvent.press(await screen.findByTestId('item-Air filter-history', {}, { timeout: 5000 }));
  expect(await screen.findByTestId('detail-details-button')).toHaveTextContent(/Part sizes, phone numbers/);

  fireEvent.press(screen.getByTestId('detail-details-button'));
  fireEvent.changeText(await screen.findByTestId('details-input'), ' 400 x 600 mm ');
  fireEvent.press(screen.getByTestId('details-save-button'));
  expect(await screen.findByTestId('detail-details')).toHaveTextContent('400 x 600 mm');
  expect((await loadQueue()).upserts).toContain(id);

  fireEvent.press(screen.getByTestId('detail-details-button'));
  expect((await screen.findByTestId('details-input')).props.value).toBe('400 x 600 mm');
  fireEvent.changeText(screen.getByTestId('details-input'), '');
  fireEvent.press(screen.getByTestId('details-save-button'));
  await waitFor(() => expect(screen.queryByTestId('detail-details')).toBeNull());
  expect((await getDerivedItemById(id))!.details).toBeNull();
});

it('editing anything else keeps them', async () => {
  const { id } = await filter();
  await updateItem(id, { details: '400 x 600 mm' });
  await updateItem(id, { name: 'Filter' });
  expect((await getDerivedItemById(id))!.details).toBe('400 x 600 mm');
});

describe('a database that may not have the column yet', () => {
  const missing = { code: 'PGRST204', message: "Could not find the 'details' column of 'items' in the schema cache" };

  /** A tiny stand-in for the items table. */
  function server(state: { hasColumn: boolean; rows: Map<string, ItemRow>; calls: ItemRow[][] }) {
    const query = (rows: unknown[]) => {
      const q: Record<string, unknown> = {};
      for (const m of ['order', 'gt']) q[m] = () => q;
      q.range = async () => ({ data: rows, error: null });
      q.limit = async () => ({ data: [], error: state.hasColumn ? null : { code: '42703', message: 'column items.details does not exist' } });
      return q;
    };
    (requireSupabase as jest.Mock).mockReturnValue({
      auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) },
      from: () => ({
        upsert: async (rows: ItemRow[]) => {
          state.calls.push(rows);
          if (!state.hasColumn && rows.some((r) => 'details' in r)) return { error: missing };
          for (const r of rows) state.rows.set(r.id, { ...state.rows.get(r.id), ...r });
          return { error: null };
        },
        select: () => query([...state.rows.values()].map((r) => (state.hasColumn ? { ...r, details: r.details ?? null } : r))),
      }),
    } as never);
  }

  it('the item syncs without its details, which are kept and sent once the column exists', async () => {
    const state = { hasColumn: false, rows: new Map<string, ItemRow>(), calls: [] as ItemRow[][] };
    server(state);
    const plain = await filter();
    const noted = await updateItem((await filter()).id, { details: '400 x 600 mm' });

    await cloudUpsertMany([plain, noted]);
    expect([...state.rows.keys()].sort()).toEqual([plain.id, noted.id].sort());
    expect(await loadUnsentDetails()).toEqual([noted.id]);
    expect(await detailsReadyToSend()).toEqual([]);

    // The column arrives: until they're sent, the empty cloud value isn't taken as "cleared"
    state.hasColumn = true;
    expect('details' in (await cloudLoadItems()).find((i) => i.id === noted.id)!).toBe(false);
    expect(await detailsReadyToSend()).toEqual([noted.id]);
    await cloudUpsertMany([noted]);
    expect(await loadUnsentDetails()).toEqual([]);
    expect((await cloudLoadItems()).find((i) => i.id === noted.id)!.details).toBe('400 x 600 mm');
  });

  it("items with and without details go in separate requests, so neither clears the other's", async () => {
    const state = { hasColumn: true, rows: new Map<string, ItemRow>(), calls: [] as ItemRow[][] };
    server(state);
    const plain = await filter();
    const noted = await updateItem((await filter()).id, { details: 'x' });
    await cloudUpsertMany([plain, noted]);
    expect(state.calls.map((rows) => rows.map((r) => r.id))).toEqual([[plain.id], [noted.id]]);
  });

  it('any other refusal is still an error', async () => {
    const noted = await updateItem((await filter()).id, { details: 'x' });
    (requireSupabase as jest.Mock).mockReturnValue({
      auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) },
      from: () => ({ upsert: async () => ({ error: { code: 'SN009', message: 'details' } }) }),
    } as never);
    await expect(cloudUpsertMany([noted])).rejects.toMatchObject({ code: 'SN009' });
    expect(await loadUnsentDetails()).toEqual([]);
  });
});
