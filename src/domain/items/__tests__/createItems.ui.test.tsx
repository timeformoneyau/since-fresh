import AsyncStorage from '@react-native-async-storage/async-storage';
import { createItem, createItems } from '../service';
import { loadItems } from '../storage';

const input = (name: string) => ({ name, category: 'Other', lastDoneDate: '2026-12-01', repeatValue: 30, repeatUnit: 'days' as const });

beforeEach(() => AsyncStorage.clear());

it('adds to what is already saved, and leaves those items exactly as they were', async () => {
  await createItem(input('First'));
  const [before] = await loadItems();
  await createItems([input('Second'), { ...input('Third'), firstNote: 'Rough' }]);
  const items = await loadItems();
  expect(items[0]).toEqual(before);
  expect(items.map((i) => i.name)).toEqual(['First', 'Second', 'Third']);
  expect('note' in items[1].history[0]).toBe(false);
  expect(items[2].history[0].note).toBe('Rough');
});

it('one that is refused means none are added', async () => {
  await expect(createItems([input('Fine'), { ...input('Bad'), dueDate: '2027-02-31' }])).rejects.toThrow();
  expect(await loadItems()).toEqual([]);
});
