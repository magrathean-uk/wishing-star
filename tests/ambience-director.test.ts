import type Phaser from 'phaser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ev, Game } from '../src/core/types.ts';
import type { AmbientContext, AmbientServices } from '../src/game/world/ambience/director.ts';

const hooks = vi.hoisted(() => ({
  events: [] as string[],
  frames: [] as { dt: number; tier: string; wind: number; drawn: number }[],
  destroyed: 0,
}));
vi.mock('../src/game/world/ambience/lights.ts', () => ({
  createLights: (services: AmbientServices) => {
    const pool = services.pool(100);
    pool.warm();
    return {
      enter: () => hooks.events.push('enter'),
      event: (event: Ev) => hooks.events.push(event.t),
      step: () => hooks.events.push('step'),
      update: (context: AmbientContext) => {
        let drawn = 0;
        for (let i = 0; i < 100; i++) if (pool.take('dot')) drawn++;
        hooks.frames.push({ dt: context.dt, tier: context.tier, wind: context.wind, drawn });
      },
      destroy: () => {
        hooks.destroyed++;
      },
    };
  },
}));
vi.mock('../src/game/world/ambience/weather.ts', () => ({ createWeather: () => ({}) }));
vi.mock('../src/game/world/ambience/waterLife.ts', () => ({ createWaterLife: () => ({}) }));
vi.mock('../src/game/world/juice/mobs.ts', () => ({ createMobs: () => ({}) }));
vi.mock('../src/game/world/juice/quest.ts', () => ({ createQuest: () => ({}) }));
const { AmbientDirector, AmbientGovernor } = await import('../src/game/world/ambience/director.ts');

function fixture() {
  const images: {
    visible: boolean;
    destroyed: number;
    setVisible: (v: boolean) => unknown;
    setFrame: () => unknown;
    destroy: () => void;
  }[] = [];
  const fade = { alpha: 0, setAlpha: vi.fn(), scene: { tweens: { add: vi.fn(), killTweensOf: vi.fn() } } };
  const scene = {
    cameras: { main: { worldView: { left: 0, top: 0, right: 0, bottom: 0 } } },
    textures: { exists: () => true },
    add: {
      image: () => {
        const image = {
          visible: false,
          destroyed: 0,
          setVisible(value: boolean) {
            this.visible = value;
            return this;
          },
          setFrame() {
            return this;
          },
          destroy() {
            this.destroyed++;
          },
        };
        images.push(image);
        return image;
      },
    },
  } as unknown as Phaser.Scene;
  const game = {
    s: { area: 'home', x: 0, y: 0, xmas: false },
    c: { areas: { home: { indoor: false, dark: false, region: ['H'] } } },
  } as unknown as Game;
  const director = new AmbientDirector(scene, {} as never, {} as never, () => undefined, game);
  return { director, game, images, fade: fade as unknown as Phaser.GameObjects.Rectangle };
}

beforeEach(() => {
  hooks.events.length = 0;
  hooks.frames.length = 0;
  hooks.destroyed = 0;
});

describe('ambient director', () => {
  it('holds the clock while paused, honours reduced motion and caps visible images', () => {
    const { director, game, images } = fixture();
    expect(images).toHaveLength(100);
    director.enter(game);
    director.event({ t: 'save' }, game);
    director.step(1, 2, 'snow', 'down', game);
    expect(hooks.events).toEqual(['enter', 'save', 'step']);
    director.update(0.1, 16, 0, false, 0, 0, false);
    expect(hooks.frames.at(-1)).toMatchObject({ dt: 0.1, tier: 'full', drawn: 100 });
    const warmedImages = images.length;
    const wind = hooks.frames.at(-1)!.wind;
    director.update(0, 16, 0, false, 0, 0, false);
    expect(hooks.frames.at(-1)).toMatchObject({ dt: 0, wind });
    director.update(0.1, 16, 0, false, 0, 0, true);
    expect(hooks.frames.at(-1)).toMatchObject({ tier: 'still', drawn: 16 });
    expect(images.filter((image) => image.visible)).toHaveLength(16);
    expect(images).toHaveLength(warmedImages);
    director.destroy();
    director.destroy();
    expect(hooks.destroyed).toBe(1);
    expect(images.every((image) => image.destroyed === 1)).toBe(true);
  });

  it('never raises a dark cover on an area change, only reveals the first load, and rests the camera', () => {
    const { director, fade } = fixture();
    director.transition(fade);
    expect(fade.setAlpha).not.toHaveBeenCalled();
    expect(fade.scene.tweens.add).not.toHaveBeenCalled();
    (fade as unknown as { alpha: number }).alpha = 1;
    director.transition(fade);
    expect(fade.setAlpha).not.toHaveBeenCalled();
    expect(fade.scene.tweens.add).toHaveBeenCalledWith({ targets: fade, alpha: 0, duration: 320 });
    expect(director.cameraNudge(0, false)).toEqual({ x: 0, y: 0 });
    director.destroy();
  });
});

describe('ambient governor', () => {
  it('steps down after sustained slow frames and recovers gradually, holding while paused', () => {
    const governor = new AmbientGovernor();
    for (let i = 0; i < 120; i++) governor.sample(20, 0.02);
    expect(governor.density).toBe(0.5);
    for (let i = 0; i < 100; i++) governor.sample(20, 0);
    expect(governor.density).toBe(0.5);
    for (let i = 0; i < 700; i++) governor.sample(16, 0.016);
    expect(governor.density).toBe(1);
    governor.reset();
    expect(governor.density).toBe(1);
  });
});
