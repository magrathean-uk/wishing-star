import { afterEach, expect, it, vi } from 'vitest';
import { content } from '../src/data/content.ts';
import { KEPT_LINES, add, batch, newLog } from '../src/debug/soakLog.ts';
import { newReport, resumeReport, summary, tour, verdict } from '../src/debug/soakReport.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function prefix(mode: string, search: string) {
  vi.resetModules();
  vi.stubEnv('MODE', mode);
  vi.stubGlobal('location', { search });
  return (await import('../src/game/viewMode.ts')).savePrefix;
}

it('keeps the stress test in save slots of its own, and only in the guest game', async () => {
  expect(await prefix('guest', '?soak')).toBe('ws_soak_');
  expect(await prefix('guest', '')).toBe('ws_guest_');
  expect(await prefix('production', '?soak')).toBe('ws_');
});

it('tours every area of the game, by places which exist', () => {
  const stops = tour(content.areas);
  for (const [id, area] of Object.entries(content.areas)) {
    const places = Object.keys(area.places);
    if (places.length)
      expect(
        stops.some((s) => places.includes(s)),
        id,
      ).toBe(true);
  }
});

it('passes a quiet run and names what went wrong in a bad one', () => {
  const sample = (min: number, textures: number) => ({ min, fps: 60, artMB: 200, textures, geometries: 100 });
  const good = newReport(120, 'test', 'abc');
  good.done = true;
  good.saves = 120;
  good.samples = Array.from({ length: 40 }, (_, i) => sample(i, 300));
  expect(verdict(good)).toEqual({ pass: true, problems: [] });
  expect(summary(good)).toContain('PASS');

  const bad = resumeReport(newReport(120, 'test', 'abc'));
  bad.done = true;
  bad.freezes = 2;
  bad.saveGap = 400;
  bad.samples = Array.from({ length: 40 }, (_, i) => sample(i, 100 + i * 20));
  const { pass, problems } = verdict(bad);
  expect(pass).toBe(false);
  expect(problems.join(' ')).toMatch(/restarted 1 times.*2 freezes.*400 seconds without a save.*textures grew/s);
});

it('sends each line of the log once, in parts which fit an address, and keeps a bounded tail', () => {
  const log = newLog('abc');
  for (let i = 0; i < 100; i++) add(log, `line ${i} ${'x'.repeat(50)}`);
  const got: string[] = [];
  for (let part = batch(log, 300); part; part = batch(log, 300)) {
    expect(part.text.length).toBeLessThanOrEqual(300);
    got.push(...part.text.split('~'));
    log.sent = part.upto;
  }
  expect(got).toHaveLength(100);
  expect(got[99]).toMatch(/^100 line 99 /);
  for (let i = 0; i < KEPT_LINES + 10; i++) add(log, 'more');
  expect(log.lines).toHaveLength(KEPT_LINES);
});
