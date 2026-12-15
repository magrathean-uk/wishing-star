import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { fakeUi } from './menu-harness.ts';

const { CottagePhotoMenu } = await import('../src/game/ui/menus/photos.ts');

describe('photo controls', () => {
  it('can leave a solo pose without changing any picture, or choose to keep it', () => {
    const g = newGame(content, { seed: 5, hero: 'koala' });
    const { ui, step, sent } = fakeUi(g);
    const pose = new CottagePhotoMenu(ui, 'jetty_photo');
    step(pose, { back: true });
    expect(pose.done).toBe(true);
    expect(sent).toEqual([]);
    const solo = new CottagePhotoMenu(ui, 'jetty_photo');
    step(solo, { act: true });
    expect(sent).toEqual([{ c: 'capturePhoto', spot: 'jetty_photo', companion: undefined }]);
  });

  it('opens on the hung picture and only changes the frame on confirmation', () => {
    const g = newGame(content, { seed: 5, hero: 'koala' });
    Object.assign(g.s.photos.pictures, { jetty_photo: ['koala'], great_tree: ['koala', 'bing'] });
    g.s.photos.hung = 'jetty_photo';
    const { ui, step, sent } = fakeUi(g);
    const frame = new CottagePhotoMenu(ui);
    frame.tap(1482, 884);
    expect(g.s.photos.hung).toBe('jetty_photo');
    frame.tap(960, 884);
    step(frame, {});
    expect(sent).toEqual([{ c: 'hangPhoto', scene: 'great_tree' }]);
  });
});
