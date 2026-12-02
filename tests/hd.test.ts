import { describe, expect, it } from 'vitest';
import {
  colourOf,
  detailFactor,
  fpsLabel,
  isLossy,
  markColour,
  markOf,
  marksFor,
  nextState,
  scoreAt,
  stretchOf,
} from '../src/debug/hdscore.ts';

describe('HD score', () => {
  it('uses 1.0 and 0.8 up to 1080 lines, 0.75 and 0.5 above', () => {
    expect(marksFor(720)).toEqual({ pass: 1, amber: 0.8 });
    expect(marksFor(1080)).toEqual({ pass: 1, amber: 0.8 });
    expect(marksFor(1440)).toEqual({ pass: 0.75, amber: 0.5 });
    expect(marksFor(2160)).toEqual({ pass: 0.75, amber: 0.5 });
  });
  it('marks the eye-check cases', () => {
    // ground: 1 texel per world unit under zoom 1.25
    const ground = 1 / 1.25;
    expect(markOf(scoreAt(ground, 1080), 1080)).toBe('amber');
    expect(markOf(scoreAt(ground, 2160), 2160)).toBe('fail');
    // trees: 1.5 px per unit at the largest 1.15 size
    const tree = 1.5 / 1.15 / 1.25;
    expect(markOf(scoreAt(tree, 1080), 1080)).toBe('pass');
    expect(markOf(scoreAt(tree, 2160), 2160)).toBe('amber');
    expect(markOf(scoreAt(tree, 1440), 1440)).toBe('pass');
    expect(markOf(0.79, 1080)).toBe('fail');
    expect(markOf(0.49, 2160)).toBe('fail');
    expect(markOf(Number.POSITIVE_INFINITY, 2160)).toBe('pass');
  });
  it('scales by tier, stretch and the bridge factor', () => {
    expect(scoreAt(1.2, 1080)).toBeCloseTo(1.2);
    expect(scoreAt(1.2, 1440)).toBeCloseTo(0.9);
    expect(scoreAt(1.2, 2160)).toBeCloseTo(0.6);
    expect(scoreAt(1.2, 720)).toBeCloseTo(1.8);
    expect(scoreAt(1.2, 720, 'oak', 1.35)).toBeCloseTo(1.8 / 1.35);
    expect(detailFactor('bridge_wood')).toBe(0.67);
    expect(detailFactor('oak')).toBe(1);
    expect(scoreAt(1.2, 1080, 'bridge_wood')).toBeCloseTo(0.804);
  });
  it('halves colour for lossy WebP art only', () => {
    expect(isLossy('public/assets/ground/meadow/a/0_0.webp')).toBe(true);
    expect(isLossy('public/assets/ground/water.webp')).toBe(true);
    expect(isLossy('public/assets/ground/water-glints.png')).toBe(false);
    expect(isLossy('public/assets/portraits/x.webp')).toBe(true);
    expect(isLossy('public/assets/atlas/objects-0.webp')).toBe(false);
    expect(colourOf(0.8, 'public/assets/buildings/cottage.webp')).toBeCloseTo(0.4);
    expect(colourOf(0.8, 'public/assets/atlas/objects-0.webp')).toBeNull();
  });
  it('reads the browser stretch and writes the FPS line', () => {
    expect(stretchOf(1689, 1, 1280)).toBeCloseTo(1.32, 2);
    expect(stretchOf(1920, 2, 3840)).toBe(1);
    expect(fpsLabel(59.7, 1280, 720, 1.35)).toBe('60 FPS 1280x720 x1.35');
    expect(fpsLabel(60, 1920, 1080, 1)).toBe('60 FPS 1920x1080');
    expect(fpsLabel(60, 1920, 1080, 1, true)).toBe('60 FPS 1920x1080 HD');
  });
  it('cycles off, FPS, FPS plus HD, off and colours only the marks below pass', () => {
    expect(nextState(0)).toBe(1);
    expect(nextState(1)).toBe(2);
    expect(nextState(2)).toBe(0);
    expect(markColour('pass')).toBeNull();
    expect(markColour('amber')).toBe(0xffb000);
    expect(markColour('fail')).toBe(0xff2a2a);
  });
});
