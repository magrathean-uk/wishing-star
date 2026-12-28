// The design checklist (tools/check/checklist.ts) reads the words that the build uses and needs no private table.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// words of your own (see README.md) need not credit Dad
const ownWords = existsSync(resolve(import.meta.dirname, '../src/data/personal.local.json'));

it.skipIf(ownWords)('the design checklist runs every check without a private table', () => {
  const tool = resolve(import.meta.dirname, '../tools/check/checklist.ts');
  const { stdout } = spawnSync(process.execPath, [tool, '--verbose'], { encoding: 'utf8' });
  expect(stdout).toMatch(/^CHECKLIST (OK|FAIL) \(\d{3} checks, /m);
  // the credit that the game ships and shows
  expect(stdout).toMatch(/^passed credits_line$/m);
  // the rest may only wait for what earlier steps write: solver.json, motion.json and the smoke run's key presses
  const waiting = /solver|motion\.json|key presses/;
  expect(stdout.split('\n').filter((l) => l.startsWith('UNPROVEN ') && !waiting.test(l))).toEqual([]);
});
