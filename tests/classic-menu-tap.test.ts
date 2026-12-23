// Classic menus read an arrow pressed and released between two frames, as the 3D view's menus do.
import { expect, it } from 'vitest';
import { fakeUi } from './menu-harness.ts';
import type { Game } from '../src/core/types.ts';

const { Keys } = await import('../src/game/input.ts');
const { Menu } = await import('../src/game/ui/menu.ts');

class Probe extends Menu {
  moved = { x: 0, y: 0 };
  update(dt: number): void {
    this.moved = this.nav(dt);
  }
}

it('moves once for a tap shorter than a frame', () => {
  const { ui } = fakeUi({} as Game);
  let down!: (e: { code: string }) => void;
  ui.keys = new Keys({
    input: {
      keyboard: {
        addKey: () => ({ isDown: false }),
        on: (_event: string, fn: typeof down) => {
          down = fn;
        },
      },
    },
    game: { events: { on: () => undefined } },
  } as never);
  const menu = new Probe(ui);
  down({ code: 'ArrowDown' });
  menu.update(1 / 60);
  expect(menu.moved).toEqual({ x: 0, y: 1 });
  menu.update(1 / 60);
  expect(menu.moved).toEqual({ x: 0, y: 0 });
  down({ code: 'KeyA' });
  menu.update(1 / 60);
  expect(menu.moved).toEqual({ x: -1, y: 0 });
});
