import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import { RoomAmbient } from '../src/game/world/ambient.ts';

function fixture() {
  const graphics: { visible: boolean; depth: number; commands: unknown[][] }[] = [];
  const scene = {
    add: {
      graphics() {
        const item = {
          visible: false,
          depth: 0,
          commands: [] as unknown[][],
          clear() {
            this.commands = [];
            return this;
          },
          setVisible(value: boolean) {
            this.visible = value;
            return this;
          },
          setDepth(value: number) {
            this.depth = value;
            return this;
          },
          lineStyle(...args: unknown[]) {
            this.commands.push(['lineStyle', ...args]);
            return this;
          },
          lineBetween(...args: unknown[]) {
            this.commands.push(['lineBetween', ...args]);
            return this;
          },
          fillStyle(...args: unknown[]) {
            this.commands.push(['fillStyle', ...args]);
            return this;
          },
          fillTriangle(...args: unknown[]) {
            this.commands.push(['fillTriangle', ...args]);
            return this;
          },
        };
        graphics.push(item);
        return item;
      },
    },
  } as unknown as Phaser.Scene;
  const image = {
    visible: true,
    x: 100,
    y: 100,
    originX: 0.5,
    originY: 1,
    displayWidth: 80,
    displayHeight: 80,
    depth: 100,
    alpha: 1,
  } as Phaser.GameObjects.Image;
  const view = { left: 0, right: 500, top: 0, bottom: 500 } as Phaser.Geom.Rectangle;
  return { ambient: new RoomAmbient(scene), graphics, image, view };
}

describe('room ambient motion', () => {
  it('moves on the existing counter and freezes during an ordinary pause', () => {
    const { ambient, graphics, image, view } = fixture();
    ambient.begin(0.1, false, false);
    ambient.draw('cafe', image, 0, view);
    ambient.end();
    const first = ambient.snapshot();
    expect(first.samples).toHaveLength(1);
    expect(first.samples[0]!.x).toBeGreaterThan(60);
    expect(first.samples[0]!.x).toBeLessThan(140);
    expect(graphics[0]!.depth).toBe(100.2);

    ambient.begin(0.1, false, false);
    ambient.draw('cafe', image, 0, view);
    ambient.end();
    const moved = ambient.snapshot();
    expect(moved.samples[0]!.x).toBeGreaterThan(first.samples[0]!.x);
    ambient.begin(0.1, true, false);
    ambient.draw('cafe', image, 0, view);
    ambient.end();
    expect(ambient.snapshot()).toEqual(moved);
  });

  it('stagger-glints nearby crystals, suppresses motion and reuses a bounded visible pool', () => {
    const { ambient, graphics, image, view } = fixture();
    ambient.begin(0.1, false, false);
    ambient.draw('crystal', image, 0, view);
    ambient.draw('crystal', image, 0.25, view);
    ambient.end();
    expect(ambient.snapshot().samples[0]!.alpha).not.toBe(ambient.snapshot().samples[1]!.alpha);

    ambient.begin(0.1, false, true);
    ambient.draw('crystal', image, 0, view);
    ambient.end();
    expect(ambient.snapshot().samples).toEqual([]);
    expect(graphics.every((item) => !item.visible)).toBe(true);
    expect(ambient.snapshot().time).toBe(0.1);

    ambient.begin(0.1, false, false);
    for (let i = 0; i < 20; i++) ambient.draw('crystal', image, i / 20, view);
    ambient.draw('crystal', { ...image, x: 2000 } as Phaser.GameObjects.Image, 0, view);
    ambient.end();
    expect(graphics).toHaveLength(12);
    expect(ambient.snapshot().samples).toHaveLength(12);

    ambient.begin(0, true, false);
    ambient.draw('crystal', { ...image, x: 2000 } as Phaser.GameObjects.Image, 0, view);
    ambient.end();
    expect(graphics.every((item) => !item.visible)).toBe(true);
  });
});
