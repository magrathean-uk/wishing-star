import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cottagePaths } from '../tools/hd/texel.mjs';

const read = (file: string) => readFileSync(file, 'utf8');

test('the cottage score covers all six sprites and tolerates source reflow', () => {
  const { rows } = cottagePaths((file) => read(file).replace('wall(t.face', 'wall(\n /* trophy */ t.face'));
  expect(Object.fromEntries(rows.map(({ name, size }) => [name, size]))).toEqual({
    photo_frame: 64,
    face_spider_jockey: 34,
    face_creeper_king: 34,
    treasure_crown: 34,
    painting_star: 40.32,
    painting_sea: 40.32,
  });
});

test('a changed scale or a commented-out drawing call invalidates the score', () => {
  for (const replacement of ['wall(t.face, t.x, WALL_Y - 0.02, 35, -869)', '/* $& */']) {
    expect(() => cottagePaths((file) => read(file).replace(/wall\(t\.face[^;]+\)/, replacement))).toThrow(
      /drawing path changed/,
    );
  }
});
