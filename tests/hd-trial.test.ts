import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { difference, isScenery, SAMPLE, trial } from '../tools/art/hd-trial.ts';

const ROOT = resolve(import.meta.dirname, '..');
const HD = join(ROOT, 'public/assets/hd');
const SMALL = 'objects-4@2-foliage-1.webp';
let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ws-hd-trial-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the HD scenery trial', () => {
  it('takes scenery and leaves characters and items alone', async () => {
    const all = readdirSync(HD).filter((file) => file.endsWith('.webp'));
    const left = all.filter((file) => !isScenery(file));
    expect(left.filter((file) => !file.includes('@2-cast-') && !file.startsWith('items-'))).toEqual([]);
    expect(all.filter(isScenery).some((file) => file.includes('-cast-') || file.startsWith('items-'))).toBe(false);
    for (const file of SAMPLE) expect(all.filter(isScenery)).toContain(file);
    await expect(trial(dir, [left[0]!])).rejects.toThrow('not scenery');
    await expect(trial(dir, ['../index.json'])).rejects.toThrow('not in the HD index');
    expect(readdirSync(dir)).toEqual([]);
  });

  it('refuses to write into the checkout, also through a link', async () => {
    await expect(trial(HD, [SMALL])).rejects.toThrow('outside the checkout');
    symlinkSync(ROOT, join(dir, 'link'));
    await expect(trial(join(dir, 'link', 'new-folder', 'deeper'), [SMALL])).rejects.toThrow('outside the checkout');
    expect(existsSync(join(ROOT, 'new-folder'))).toBe(false);
  });

  const otherCase = join(dirname(ROOT), basename(ROOT).toUpperCase());
  it.skipIf(otherCase === ROOT || !existsSync(otherCase))(
    'recognises the checkout under a different spelling',
    async () => {
      const inside = mkdtempSync(join(ROOT, 'trial-probe-'));
      try {
        await expect(trial(join(otherCase, basename(inside)), [SMALL])).rejects.toThrow('outside the checkout');
        expect(readdirSync(inside)).toEqual([]);
      } finally {
        rmSync(inside, { recursive: true, force: true });
      }
    },
  );

  it('starts in an empty folder, so that no older report or link is in the way', async () => {
    symlinkSync(HD, join(dir, 'quality-95'));
    await expect(trial(dir, [SMALL])).rejects.toThrow('must be empty');
    expect(readdirSync(dir)).toEqual(['quality-95']);
  });

  it('writes each setting beside an unchanged copy, with the same size and frames', async () => {
    const before = readFileSync(join(HD, SMALL));
    const report = await trial(dir, [SMALL, SMALL]);
    expect(report).toHaveLength(1);
    const sheet = report[0];
    expect(readFileSync(join(HD, SMALL)).equals(before)).toBe(true);
    expect(readFileSync(join(dir, 'now', SMALL)).equals(before)).toBe(true);
    expect(sheet!.settings.map((s) => s.setting)).toEqual(['near-lossless-60', 'quality-95']);
    for (const { setting, bytes, largest, frames } of sheet!.settings) {
      expect(readFileSync(join(dir, setting, SMALL)).length).toBe(bytes);
      expect(frames).toHaveLength(5);
      expect(frames.some((frame) => frame.rmse > 0)).toBe(true);
      // the largest change of the whole sheet, whichever frame has the worst outline
      expect(largest.max).toBe(Math.max(...frames.map((frame) => frame.max)));
      expect(frames.find((frame) => frame.name === largest.name)!.max).toBe(largest.max);
    }
    expect(readFileSync(join(dir, 'compare.html'), 'utf8')).toContain(`data-img="${SMALL}"`);
  });

  it('counts what a player can see: not colour under full transparency, and the outline apart', () => {
    const image = (...d: number[]) => ({ w: 2, h: 1, d: new Uint8Array(d) });
    const whole: [number, number, number, number] = [0, 0, 2, 1];
    const a = image(10, 20, 30, 0, 100, 100, 100, 255);
    expect(difference(a, image(250, 0, 0, 0, 100, 100, 100, 255), whole)).toEqual({
      rmse: 0,
      edge: 0,
      max: 0,
      alpha: 0,
    });
    const outline = difference(image(0, 0, 0, 100, 9, 9, 9, 255), image(0, 0, 0, 151, 9, 9, 9, 255), whole);
    expect(outline.alpha).toBe(51);
    expect(outline.max).toBe(51);
    expect(outline.edge).toBeCloseTo(51 / Math.SQRT2);
    expect(outline.rmse).toBeCloseTo(51 / 2);
    expect(() => difference(a, { ...a, w: 1 }, whole)).toThrow('size changed');
  });
});
