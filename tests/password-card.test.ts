// The keyboard on an iPad covers the lower part of the picture: the password card must stay above it.
import { expect, it } from 'vitest';
import { KEYBOARD_TOP, passLayout } from '../src/game/ui/passLayout.ts';

it('keeps the whole password card above the keyboard on a touch screen', () => {
  const at = passLayout(true);
  const message = at.msg + 45;
  const boxes = at.boxMid + at.boxHalf;
  for (const low of [at.top + at.height, boxes, message, at.help + 45]) expect(low).toBeLessThanOrEqual(KEYBOARD_TOP);
  expect(at.head).toBeGreaterThanOrEqual(at.top);
  expect(at.sub).toBeGreaterThan(at.head + 55);
  expect(at.boxMid - at.boxHalf).toBeGreaterThan(at.sub + 40);
  expect(at.msg).toBeGreaterThan(boxes);
});

it('leaves the card where it was with a real keyboard', () => {
  expect(passLayout(false)).toMatchObject({ top: 260, height: 520, boxMid: 500, boxHalf: 60, msg: 580 });
});
