import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('provides high-density versions of the common rooms, fences, rocks and playground props', () => {
  const path = resolve(import.meta.dirname, '../public/assets/hd/index.json');
  const index = JSON.parse(readFileSync(path, 'utf8')) as {
    k: number;
    minLines: number;
    pages: Record<string, { frames: Record<string, number[]> }[]>;
  };
  const names = new Set(
    Object.values(index.pages).flatMap((pages) => pages.flatMap((page) => Object.keys(page.frames))),
  );
  expect(index.k).toBe(2);
  expect(index.minLines).toBeGreaterThanOrEqual(1800);
  for (const name of [
    'cafe_seat',
    'cafe_counter',
    'cafe_table',
    'plot_fence_h',
    'plot_fence_h_snow',
    'hedge',
    'hedge_v3_snow',
    'garden_bench',
    'iron_rock',
    'coal_rock',
    'crystal',
    'swing_set',
    'swing_set_snow',
    'seesaw',
    'trampoline',
    'chest',
    'great_tree',
    'great_tree_lit_snow',
    'gum_tree_v1',
  ]) {
    expect(names.has(name), name).toBe(true);
  }
});
