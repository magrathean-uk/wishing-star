import { expect, test, vi } from 'vitest';
// @ts-expect-error Phaser's own source, without types
import RequestAnimationFrame from '../node_modules/phaser/src/dom/RequestAnimationFrame.js';
import { installHalfRate } from '../src/game/halfRate.ts';

// Phaser asks for the next frame after the step returns, so a step that throws must not reach it.
test('one bad frame does not freeze the game', () => {
  const queue: ((t: number) => void)[] = [];
  vi.stubGlobal('window', {
    requestAnimationFrame: (f: (t: number) => void) => queue.push(f),
    cancelAnimationFrame: () => {},
  });
  let frames = 0;
  // step lives on the prototype, as on Phaser's TimeStep: a step of its own counts as already wrapped
  class Loop {
    step(_t: number) {
      if (++frames === 3) throw new Error('one bad frame');
    }
  }
  const loop = new Loop();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  installHalfRate({ loop } as never);
  const raf = new RequestAnimationFrame();
  raf.start(loop.step.bind(loop), false, 16);
  for (let t = 16; t < 400; t += 16) {
    try {
      queue.shift()?.(t);
    } catch {
      // the browser reports an uncaught error and goes on
    }
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(frames).toBeGreaterThan(10);
});
