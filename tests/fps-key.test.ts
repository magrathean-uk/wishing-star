// The key beside 1 shows the frame rate and hides it again. The coloured boxes for checking pictures are for
// development: no number of presses brings them up in the game the children play.
import { expect, it, vi } from 'vitest';

vi.mock('../src/debug/hdwalk.ts', () => ({ hdWalk: () => ({ recs: [] }) }));
const { keyState } = await import('../src/debug/hdoverlay.ts');

it('switches only the frame rate in a release build', () => {
  expect(keyState(0, false)).toBe(1);
  expect(keyState(1, false)).toBe(0);
  expect(keyState(2, false)).toBe(0);
});

it('keeps the overlay as the second press in development', () => {
  expect(keyState(0, true)).toBe(1);
  expect(keyState(1, true)).toBe(2);
  expect(keyState(2, true)).toBe(0);
});
