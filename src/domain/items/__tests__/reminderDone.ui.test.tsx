import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, subDays } from 'date-fns';
import { createItem, deleteItem, getDerivedItemById, markDoneFromReminder, markItemDone, undoMarkDone, updateItem } from '../service';

const today = new Date();
const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const ago = (n: number) => ymd(subDays(today, n));

beforeEach(() => AsyncStorage.clear());

const gutters = () =>
  createItem({ name: 'Gutters', category: 'Household', lastDoneDate: ago(40), repeatValue: 30, repeatUnit: 'days' });
const rego = (repeat: boolean) =>
  createItem({
    name: 'Rego', category: 'Auto', lastDoneDate: ymd(today), dueDate: ago(1),
    repeatValue: repeat ? 12 : null, repeatUnit: repeat ? 'months' : null,
  });

it('records a Done today, keeps the history, and can be undone', async () => {
  const { id } = await gutters();
  const result = await markDoneFromReminder(id, ago(10));
  if (result.outcome !== 'done') throw new Error(result.outcome);
  expect((await getDerivedItemById(id))!.history.map((e) => e.date).sort()).toEqual([ago(40), ymd(today)]);

  await undoMarkDone(id, result.entryId, result.previousLastDoneDate, result.previousDueDate);
  const back = (await getDerivedItemById(id))!;
  expect(back.lastDoneDate).toBe(ago(40));
  expect(back.history).toHaveLength(1);
});

it('the same tap twice records once', async () => {
  const { id } = await gutters();
  await markDoneFromReminder(id, ago(10));
  expect((await markDoneFromReminder(id, ago(10))).outcome).toBe('already');
  expect((await getDerivedItemById(id))!.history).toHaveLength(2);
});

it('an old reminder records nothing once the item was done another day', async () => {
  const { id } = await gutters();
  await markItemDone(id, ago(2));
  expect((await markDoneFromReminder(id, ago(10))).outcome).toBe('changed');
  expect((await getDerivedItemById(id))!.lastDoneDate).toBe(ago(2));
});

it('an old reminder records nothing once the item no longer repeats', async () => {
  const { id } = await gutters();
  await updateItem(id, { repeatValue: null, repeatUnit: null });
  expect((await markDoneFromReminder(id, ago(10))).outcome).toBe('changed');
  expect((await getDerivedItemById(id))!.history).toHaveLength(1);
});

it('moves a repeating due date on, and undo puts it back', async () => {
  const { id } = await rego(true);
  const result = await markDoneFromReminder(id, ago(1));
  if (result.outcome !== 'done') throw new Error(result.outcome);
  expect((await getDerivedItemById(id))!.dueDate! > ymd(today)).toBe(true);
  await undoMarkDone(id, result.entryId, result.previousLastDoneDate, result.previousDueDate);
  expect((await getDerivedItemById(id))!.dueDate).toBe(ago(1));
});

it('finishes a one-off due date', async () => {
  const { id } = await rego(false);
  expect((await markDoneFromReminder(id, ago(1))).outcome).toBe('done');
  expect((await getDerivedItemById(id))!.dueDate ?? null).toBeNull();
});

it('says so when the item was deleted', async () => {
  const { id } = await gutters();
  await deleteItem(id);
  expect(await markDoneFromReminder(id, ago(10))).toEqual({ outcome: 'gone' });
});
