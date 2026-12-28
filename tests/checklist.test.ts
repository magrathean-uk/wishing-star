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
  // These read what earlier steps wrote (solver.json, motion.json, the smoke run's key presses). Such a file may be
  // missing, old or half done here, so only the checklist itself judges them. A check's name is in small letters;
  // the solver's own errors begin with a run number or a capital.
  const generated =
    /^(letters_milestones|cadence|alive_idle|alive_walk|alive_talk|hero_clips|mob_clips|facings|calm_start)$/;
  const failed = [...stdout.matchAll(/^UNPROVEN ([a-z]\w*) .*$/gm)].filter((m) => !generated.test(m[1]!));
  expect(failed.map((m) => m[0])).toEqual([]);
});
