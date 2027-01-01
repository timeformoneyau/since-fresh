/**
 * One line, typed or spoken, into the Add form: "dentist every 6 months, last
 * went 3 March", "car rego due 5 December every year". Pure; everything found
 * is shown in the form to check before saving, so a wrong guess costs a tap.
 *
 * Runs on the phone: nothing typed or said here is sent anywhere. Dates are
 * read by chrono-node, day first (3/4 is 3 April).
 */

import { addWeeks, addYears, format, isValid, startOfDay } from 'date-fns';
import { GB } from 'chrono-node/en';
import type { RepeatUnit } from '../../types';
import { MAX_REPEAT } from '../items/repeat.ts';

export interface QuickLine {
  name: string;
  /** "Until it's due" (YYYY-MM-DD). */
  dueDate?: string;
  /** "Since I last did it" (YYYY-MM-DD). */
  lastDoneDate?: string;
  repeat?: { value: number; unit: RepeatUnit };
}

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, eighteen: 18, other: 2, second: 2, third: 3,
};
const NUM = `\\d{1,3}|${Object.keys(NUMBERS).join('|')}`;
const UNIT = 'day|week|fortnight|month|quarter|year';
const DAY = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';

const number = (word: string | undefined): number => (word ? NUMBERS[word.toLowerCase()] ?? Number(word) : 1);

function repeatOf(value: number, unit: string): QuickLine['repeat'] {
  const u = unit.toLowerCase();
  const [n, base] = u === 'fortnight' ? [value * 2, 'week'] : u === 'quarter' ? [value * 3, 'month'] : [value, u];
  return n >= 1 && n <= MAX_REPEAT ? { value: n, unit: `${base}s` as RepeatUnit } : undefined;
}

const ADVERBS: Record<string, [number, string]> = {
  daily: [1, 'day'], weekly: [1, 'week'], fortnightly: [1, 'fortnight'], monthly: [1, 'month'],
  quarterly: [1, 'quarter'], yearly: [1, 'year'], annually: [1, 'year'], annual: [1, 'year'],
};

/** How often, and the line without it. */
function takeRepeat(line: string): { repeat?: QuickLine['repeat']; rest: string } {
  const rules: Array<[RegExp, (m: RegExpExecArray) => QuickLine['repeat']]> = [
    // "twice a year", "3 times a month"
    [new RegExp(`\\b(twice|(?:${NUM}) times) (?:a|an|per|each|every) (week|month|year)\\b`, 'i'), (m) => {
      const times = /twice/i.test(m[1]) ? 2 : number(m[1].split(' ')[0]);
      const unit = m[2].toLowerCase();
      const [value, smaller] = unit === 'year' ? [12 / times, 'month'] : unit === 'month' ? [30 / times, 'day'] : [7 / times, 'day'];
      return repeatOf(Math.max(1, Math.round(value)), smaller);
    }],
    // "every 6 months", "every couple of weeks", "every other week", "once a year", "each month"
    [new RegExp(`\\b(?:(?:once )?(?:every|each)|once (?=an? ))\\s*(?:(${NUM})\\s+(?:of\\s+)?)?(${UNIT})s?\\b`, 'i'),
      (m) => repeatOf(number(m[1]), m[2])],
    // "six-monthly", "3 yearly"
    [new RegExp(`\\b(${NUM})[- ](week|month|year)ly\\b`, 'i'), (m) => repeatOf(number(m[1]), m[2])],
    [new RegExp(`\\b(${Object.keys(ADVERBS).join('|')})\\b`, 'i'), (m) => repeatOf(...ADVERBS[m[1].toLowerCase()])],
  ];
  for (const [pattern, read] of rules) {
    const m = pattern.exec(line);
    const repeat = m && read(m);
    if (m && repeat) return { repeat, rest: cut(line, m.index, m[0].length) };
  }
  // "every Monday": weekly, and the day is still a date to read
  const day = new RegExp(`\\bevery (?=(?:${DAY})\\b)`, 'i').exec(line);
  return day ? { repeat: { value: 1, unit: 'weeks' }, rest: line.replace(day[0], 'on ') } : { rest: line };
}

const cut = (s: string, at: number, length: number) => `${s.slice(0, at)} , ${s.slice(at + length)}`;

const PAST = /\b(last|did|done|went|had|was|were|ago|since|yesterday|cleaned|changed|replaced|serviced)\b/i;
const FUTURE = /\b(due|by|until|before|expir\w*|ends?|renew\w*|next|tomorrow|cancel|book\w*|needs?|remind|in (?:\d|an?\b|one|two|three|four|five|six))\b/i;

/** Words that introduce a date or an instruction, left over once the date is out. */
const LEAD = /^(?:(?:please|can you|remind me(?: again)?(?: to| about| that)?|i (?:need|have|want) to|i|we|don't forget(?: to)?|i last|add|track|to|my|the|it's|its)\s+)+/i;
const TAIL = /[\s,.;:-]+(?:(?:which |that )?(?:(?:i|we|it|they) )?(?:was |were |is |are |'s )?(?:last |next |first )?(?:due|done|did(?: it| this| that)?|went|had(?: it)?|expires?|expiring|ends?|ending|renews?|starting|from|since|until|on|by|at|in|before|for|around|about|again|last(?: one| time)?|next|was|is|and|it|i|the|of)?)$/i;

function tidyName(text: string): string {
  let name = text.replace(/\s+/g, ' ').replace(/(?:\s*,\s*)+/g, ', ').replace(/^[\s,.;:-]+/, '').trim();
  for (let before = ''; before !== name;) {
    before = name;
    name = name.replace(LEAD, '').replace(TAIL, '').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '');
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');

/** What a line says, or null when there's no name in it. */
export function parseLine(line: string, now: Date): QuickLine | null {
  const { repeat, rest } = takeRepeat(line.trim().replace(/\s+/g, ' '));
  const today = startOfDay(now);
  const text = rest
    .replace(/\b(?:on |at |over |this )*(?:the )?weekend\b/i, (m) => (/last/i.test(rest) ? m : 'on saturday'))
    .replace(/\bfortnight\b/gi, '2 weeks');

  // Noon, so "in 3 days" never lands a day out around midnight
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const found = (forward: boolean) =>
    GB.parse(text, noon, { forwardDate: forward }).filter((r) => r.start.isCertain('day') || r.start.isCertain('month') || r.start.isCertain('weekday') || r.start.isCertain('year'));
  // "7 day trial ends in 7 days": a bare length isn't the date if there's another
  const pick = (forward: boolean) => {
    const all = found(forward);
    return all.find((r) => !/^\d+[- ]\w+$/.test(r.text)) ?? all[0];
  };
  const hit = pick(true);
  if (!hit) {
    const name = tidyName(text);
    return name ? { name, ...(repeat ? { repeat } : {}) } : null;
  }

  // Past or coming: the words next to the date first, then anywhere
  const before = text.slice(0, hit.index).split(',').pop() ?? '';
  const near = `${before} ${hit.text}`;
  const past = PAST.test(near) && !FUTURE.test(near) ? true : FUTURE.test(near) ? false : PAST.test(text) && !FUTURE.test(text);

  const read = (past ? pick(false) ?? hit : hit).start;
  let date = startOfDay(read.date());
  if (!isValid(date)) return { name: tidyName(text), ...(repeat ? { repeat } : {}) };
  const explicitYear = read.isCertain('year');
  if (past && date > today && !explicitYear) date = read.isCertain('weekday') ? addWeeks(date, -1) : addYears(date, -1);
  if (!past && date < today && !explicitYear) date = read.isCertain('weekday') ? addWeeks(date, 1) : addYears(date, 1);

  const name = tidyName(cut(text, hit.index, hit.text.length));
  if (!name) return null;
  const when = past
    ? { lastDoneDate: ymd(date > today ? today : date) }
    // A date that has gone can't be "due": it's when it was done
    : date < today ? { lastDoneDate: ymd(date) } : { dueDate: ymd(date) };
  return { name, ...when, ...(repeat ? { repeat } : {}) };
}

