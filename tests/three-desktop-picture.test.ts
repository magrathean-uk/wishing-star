import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { DESKTOP_FRAMES, FrameBudget, INTEGRATED_FRAMES, WORLD_FRAMES, worldTiming } from '../src/game/display.ts';
import { sceneLimit, sceneStart } from '../src/game/three/device.ts';
import { SceneQuality } from '../src/game/three/quality.ts';
import { sceneStep } from '../src/game/three/screen.ts';
import { ScenicPaint } from '../src/game/three/sculpt.ts';

const mac = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)';
const laptop = 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';
const desk = { maxTouchPoints: 0, hardwareConcurrency: 12 };

/** The world of one machine: its frame budget, its scenery and its width, as Screen puts them together. */
function machine(gpu: string, device = desk, screen = 3456) {
  const small = device.maxTouchPoints > 0;
  const native = Math.min(screen, sceneLimit(small, gpu));
  const quality = new SceneQuality(small, false);
  quality.scene = 'world';
  const budget = new FrameBudget(worldTiming(gpu, device));
  const me = {
    width: native,
    native,
    quality,
    drops: 0,
    /** run for so many milliseconds; the frame time may depend on what is drawn */
    run(ms: number, frame: number | (() => number)) {
      for (let t = 0; t < ms; ) {
        const delta = typeof frame === 'number' ? frame : frame();
        t += delta;
        const direction = budget.sample(delta);
        if (!direction) continue;
        if (direction < 0) me.drops++;
        const next = sceneStep(quality, me.width, native, direction, budget.rate, false, small);
        if (next === me.width) budget.unused();

        me.width = next ?? me.width;
      }
    },
    get full() {
      return me.width === native && quality.level === 0;
    },
  };
  return me;
}

describe('the picture on a Mac', () => {
  it('comes back within half a minute after another program held the machine up', () => {
    const m = machine(mac);
    m.run(10_000, 1000 / 120);
    expect(m.full).toBe(true);
    // Half a second at 14 frames a second, twice.
    m.run(500, 70);
    m.run(2000, 1000 / 120);
    m.run(500, 70);
    expect(m.full).toBe(false);
    m.run(35_000, 1000 / 120);
    expect(m.full).toBe(true);
  });

  it('comes back as fast after an hour of hold-ups, because nothing was tried in between', () => {
    const m = machine(mac);
    for (let i = 0; i < 40; i++) {
      m.run(60_000, 1000 / 120);
      expect(m.full, 'after hold-up ' + i).toBe(true);
      m.run(500, 70);
      expect(m.full).toBe(false);
    }
  });

  it('is not touched by a few seconds of slightly slower frames', () => {
    const m = machine(mac);
    m.run(10_000, 1000 / 120);
    m.run(3000, 1000 / 50);
    m.run(10_000, 1000 / 120);
    expect(m.drops).toBe(0);
    m.run(12_000, 1000 / 50);
    expect(m.drops).toBeGreaterThan(0);
  });

  it('draws more than 1920 pixels only with the graphics of a Mac, never on a tablet or an older laptop', () => {
    expect(sceneLimit(false, mac)).toBe(2560);
    expect(sceneLimit(false, 'Apple GPU')).toBe(2560);
    expect(sceneStart(mac)).toBe(Infinity);
    expect(sceneStart('Apple GPU')).toBe(1920);
    expect(sceneLimit(false, laptop)).toBe(1920);
    expect(sceneLimit(false, 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5070)')).toBe(1920);
    expect(sceneLimit(true, 'Apple GPU')).toBe(1280);
    expect(worldTiming(laptop, desk)).toBe(INTEGRATED_FRAMES);
    expect(worldTiming('Apple GPU', { maxTouchPoints: 5, hardwareConcurrency: 8 })).toBe(WORLD_FRAMES);
    expect(worldTiming(mac, desk)).toBe(DESKTOP_FRAMES);
  });

  it('gives the extra pixels up before any scenery, and takes them back last', () => {
    const q = new SceneQuality(false, false);
    q.scene = 'world';
    expect(sceneStep(q, 2560, 2560, -1, 50)).toBe(2240);
    expect(sceneStep(q, 2560, 2560, -1, 30)).toBe(1920);
    expect(q.level).toBe(0);
    expect(sceneStep(q, 1920, 2560, -1, 50)).toBeUndefined();
    expect(q.level).toBe(1);
    expect(sceneStep(q, 1600, 2560, 1, 60)).toBe(1920);
    expect(sceneStep(q, 1920, 2560, 1, 60)).toBeUndefined();
    expect(q.level).toBe(0);
    expect(sceneStep(q, 1920, 2560, 1, 60)).toBe(2240);
    // A small window has no extra pixels to give.
    expect(sceneStep(q, 1440, 1440, -1, 50)).toBeUndefined();
  });

  it('settles on a slower Mac instead of trying the full width again and again', () => {
    const m = machine(mac);
    // 45 frames a second at 2560 pixels, 60 at 1920.
    m.run(240_000, () => 1000 / Math.min(60, (45 * 2560 ** 2) / m.width ** 2));
    expect(m.drops).toBeLessThan(8);
    expect(m.quality.level).toBe(0);
    expect(m.width).toBeGreaterThanOrEqual(1920);
  });

  it('limits the grain of the wood, and looks it up per pixel on a desktop only', () => {
    const tex = new T.Texture();
    const shaderOf = (quality: SceneQuality) => {
      const paint = new ScenicPaint(tex, tex, tex, false, quality);
      const defines = [paint.solid, paint.fringe, paint.material].map((m) => m.defines?.SCENIC_FINE);
      const shader = { ...T.ShaderLib.standard, uniforms: { ...T.ShaderLib.standard.uniforms } };
      paint.solid.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer);
      paint.dispose();
      return { defines, code: shader.fragmentShader };
    };
    const desktop = shaderOf(new SceneQuality(false, false));
    expect(desktop.defines).toEqual([1, 1, 1]);
    expect(desktop.code).toContain('normal-tilt/(1.+length(tilt)');
    expect(shaderOf(new SceneQuality(true, false)).defines).toEqual([undefined, undefined, undefined]);
    expect(shaderOf(new SceneQuality(false, true)).defines).toEqual([undefined, undefined, undefined]);
    tex.dispose();
  });
});
