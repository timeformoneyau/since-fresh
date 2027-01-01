/**
 * Home setup: common jobs to tick off a list, instead of adding each one by
 * hand. Pure, so it runs under `npm test`; HomeSetupScreen.tsx shows it.
 *
 * Gaps are neutral memory aids for an Australian household, not advice, and
 * each can be changed afterwards. The smoke alarm ones follow the SA
 * Metropolitan Fire Service's fact sheet (test monthly, clean every 6 months,
 * battery yearly, replace at 10 years).
 */

import { format, subDays } from 'date-fns';
import type { RepeatUnit } from '../../types';
import type { CreateItemInput } from '../items/types';
import { intervalToDays } from '../../utils/dateUtils.ts';

export interface HomeJob {
  name: string;
  category: string;
  /** Null: once, by its due date (only with `until`). */
  repeatValue: number | null;
  repeatUnit: RepeatUnit | null;
  /** Has a due date to enter, rather than a last time done. */
  until?: true;
}

const since = (name: string, category: string, repeatValue: number, repeatUnit: RepeatUnit): HomeJob => ({
  name, category, repeatValue, repeatUnit,
});
const until = (name: string, category: string, years: number | null): HomeJob => ({
  name, category, repeatValue: years, repeatUnit: years === null ? null : 'years', until: true,
});

export const HOME_JOBS: HomeJob[] = [
  since('Test smoke alarms', 'Household', 1, 'months'),
  since('Clean smoke alarms', 'Household', 6, 'months'),
  since('Smoke alarm battery', 'Household', 12, 'months'),
  since('Replace smoke alarms', 'Household', 10, 'years'),
  since('Test safety switches', 'Household', 3, 'months'),
  since('Gutters', 'Household', 12, 'months'),
  since('Air-con filter', 'Household', 3, 'months'),
  since('Range hood filter', 'Household', 3, 'months'),
  since('Dishwasher filter', 'Household', 3, 'months'),
  since('Clean washing machine', 'Household', 3, 'months'),
  since('Fridge coils', 'Household', 6, 'months'),
  since('Water filter', 'Household', 6, 'months'),
  since('Turn the mattress', 'Household', 6, 'months'),
  since('Pest inspection', 'Household', 12, 'months'),
  since('Dentist', 'Health', 6, 'months'),
  since('GP check-up', 'Health', 12, 'months'),
  since('Skin check', 'Health', 12, 'months'),
  since('Eye test', 'Health', 24, 'months'),
  since('New toothbrush', 'Health', 3, 'months'),
  since('Car service', 'Auto', 12, 'months'),
  since('Tyre pressure', 'Auto', 1, 'months'),
  since('Wiper blades', 'Auto', 12, 'months'),
  until('Car rego', 'Auto', 1),
  until('Home insurance', 'Admin', 1),
  until("Driver's licence", 'Admin', null),
  until('Passport', 'Admin', null),
  since('Back up photos', 'Admin', 1, 'months'),
];

export type RoughTime = 'this-month' | 'few-months' | 'about-a-year' | 'not-sure';

export const ROUGH_TIMES: { key: RoughTime; label: string }[] = [
  { key: 'not-sure', label: 'Not sure' },
  { key: 'this-month', label: 'This month' },
  { key: 'few-months', label: 'A few months ago' },
  { key: 'about-a-year', label: 'About a year ago' },
];

/** "Not sure" comes due within this many days, so an unknown isn't left for years. */
const UNSURE_DUE_WITHIN = 90;

/**
 * A rough last-done date. "Not sure" is taken as halfway through the gap (or
 * later, so it's due within three months): nothing is overdue just because
 * someone couldn't remember, and a whole list doesn't come due at once.
 */
export function roughDate(job: HomeJob, when: RoughTime, now: Date): string {
  const gap = intervalToDays(job.repeatValue!, job.repeatUnit!);
  const daysAgo =
    when === 'this-month' ? Math.min(14, Math.floor(gap / 2))
    : when === 'few-months' ? 90
    : when === 'about-a-year' ? 365
    : Math.max(Math.floor(gap / 2), gap - UNSURE_DUE_WITHIN);
  return format(subDays(now, daysAgo), 'yyyy-MM-dd');
}

/** Kept on the first history entry, so a guess never reads as a record. */
export const ROUGH_NOTE = 'Rough date from setup';

/** What was chosen for a ticked job: a rough time, or (until) its due date. */
export interface JobChoice {
  when: RoughTime;
  dueDate: string | null;
}

export const DEFAULT_CHOICE: JobChoice = { when: 'not-sure', dueDate: null };

/** Ready to add: a job with a due date needs the date. */
export function isReady(job: HomeJob, choice: JobChoice): boolean {
  return !job.until || choice.dueDate !== null;
}

export function toInput(job: HomeJob, choice: JobChoice, now: Date): CreateItemInput {
  const common = { name: job.name, category: job.category, repeatValue: job.repeatValue, repeatUnit: job.repeatUnit };
  return job.until
    ? { ...common, lastDoneDate: format(now, 'yyyy-MM-dd'), dueDate: choice.dueDate }
    : { ...common, lastDoneDate: roughDate(job, choice.when, now), firstNote: ROUGH_NOTE };
}

const key = (name: string) => name.trim().toLowerCase();

/** Jobs not already on the list, by name. */
export function jobsToOffer(existingNames: string[]): HomeJob[] {
  const have = new Set(existingNames.map(key));
  return HOME_JOBS.filter((j) => !have.has(key(j.name)));
}
