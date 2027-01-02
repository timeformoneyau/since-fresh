import { ringTurns } from '../DaysRing';

it('fills the right half first, then the left, and never past full', () => {
  expect(ringTurns(0)).toEqual({ right: 0, left: 0 });
  expect(ringTurns(0.25)).toEqual({ right: 90, left: 0 });
  expect(ringTurns(0.5)).toEqual({ right: 180, left: 0 });
  expect(ringTurns(0.75)).toEqual({ right: 180, left: 90 });
  expect(ringTurns(3)).toEqual({ right: 180, left: 180 });
});
