// The slicer empties a character's folder before it writes, so it must not start on half a set of sheets: it would
// replace the full art with fewer clips, or with the older walk (tools/art/process.ts, missingSheets).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { cast } from '../tools/art/cast.ts';
import { fineSheetsFor, sheetsFor } from '../tools/art/sheets.ts';

const base = mkdtempSync(join(tmpdir(), 'ws-missing-sheets-'));
const masters = join(base, 'masters');
const cut = join(base, 'cut');
const hero = cast.find((c) => c.id === 'ellie')!;
const fine = fineSheetsFor(hero).map((s) => s.key);
const old = sheetsFor(hero).map((s) => s.key);
const before = process.env.WS_ART_MASTERS;
let missing: typeof import('../tools/art/process.ts').missingSheets;

const lay = (keys: string[]) => {
  mkdirSync(join(masters, hero.id), { recursive: true });
  for (const key of keys) writeFileSync(join(masters, hero.id, `${key}.png`), '');
};

beforeAll(async () => {
  // process.ts reads the folder of the masters once, when it is loaded
  process.env.WS_ART_MASTERS = masters;
  missing = (await import('../tools/art/process.ts')).missingSheets;
});
afterEach(() => {
  rmSync(masters, { recursive: true, force: true });
  rmSync(cut, { recursive: true, force: true });
});
afterAll(() => {
  if (before === undefined) delete process.env.WS_ART_MASTERS;
  else process.env.WS_ART_MASTERS = before;
  rmSync(base, { recursive: true, force: true });
});

it('names the rest of a layout that is begun, also when the older sheets are whole', () => {
  lay([...old, ...fine.slice(1)]);
  expect(missing(hero, cut)).toEqual([fine[0]]);
});

it('names an older sheet that is gone', () => {
  lay(old.slice(1));
  expect(missing(hero, cut)).toEqual([old[0]]);
});

it('has nothing to say about a whole layout, or a character without masters', () => {
  expect(missing(hero, cut)).toEqual([]);
  lay(old);
  expect(missing(hero, cut)).toEqual([]);
  lay(fine);
  expect(missing(hero, cut)).toEqual([]);
});

it('does not go back to the older sheets for a character that was cut from the finer ones', () => {
  lay(old);
  mkdirSync(cut, { recursive: true });
  const idle = (n: number) =>
    JSON.stringify({ clips: { idle: { down: Array.from({ length: n }, (_, i) => `idle_down_${i}.png`) } } });
  writeFileSync(join(cut, 'meta.json'), idle(4));
  expect(missing(hero, cut)).toEqual(fine);
  writeFileSync(join(cut, 'meta.json'), idle(2));
  expect(missing(hero, cut)).toEqual([]);
});
