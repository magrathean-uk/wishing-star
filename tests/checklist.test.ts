// The public mode of the design checklist (tools/check/checklist.ts --public-data) judges the words that ship.
// What the solver, the motion measurements and the smoke run write is replaced here, so that files left in this
// copy by an earlier run (none, old or half done) cannot change the result. The checklist itself still reads and
// judges what it is given.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

/** Runs before the checklist: each generated file reads as `text`, or is absent when there is none for it. */
function standIn(files: Record<string, string>): string {
  const code = `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { relative, resolve, sep } from 'node:path';
    const files = ${JSON.stringify(files)};
    const generated = (p) => {
      if (typeof p !== 'string') return null;
      const rel = relative(${JSON.stringify(ROOT)}, resolve(p)).split(sep).join('/');
      return rel.startsWith('test-results/') || rel === 'art/qa/motion.json' ? rel : null;
    };
    const { existsSync, readFileSync } = fs;
    fs.existsSync = (p) => (generated(p) ? generated(p) in files : existsSync(p));
    fs.readFileSync = (p, ...rest) => {
      const rel = generated(p);
      if (!rel) return readFileSync(p, ...rest);
      if (rel in files) return files[rel];
      throw Object.assign(new Error('ENOENT: ' + rel), { code: 'ENOENT' });
    };
    syncBuiltinESMExports();
  `;
  return `data:text/javascript,${encodeURIComponent(code)}`;
}

const outputs = (solver: string, motion: string, presses: string) => ({
  'test-results/solver.json': solver,
  'art/qa/motion.json': motion,
  'test-results/calm-presses.json': presses,
});

/** The named checks that read those files. */
const FROM_OUTPUTS = [
  'letters_milestones',
  'cadence',
  'alive_idle',
  'alive_walk',
  'alive_talk',
  'hero_clips',
  'mob_clips',
  'facings',
  'calm_start',
];

describe('the public design checklist', () => {
  it.each<[string, Record<string, string>, RegExp]>([
    ['missing', {}, /^UNPROVEN Missing content or solver records$/m],
    ['partial', outputs('[{"run":1,"hero":"ellie"}]', '{"results":{}}', '{"plain":1}'), /^UNPROVEN Missing runs /m],
    ['cut short', outputs('[{"run":1,', '{"results":', '{"plain":'), /^UNPROVEN Missing content or solver records$/m],
    ['of the wrong shape', outputs('{}', '{}', 'null'), /^UNPROVEN Malformed solver records$/m],
    ['holding empty entries', outputs('[null]', 'null', '[]'), /^UNPROVEN Malformed solver records$/m],
  ])(
    'passes the shipped credit and reports generated output that is %s',
    (_, files, solverProblem) => {
      const run = spawnSync(
        process.execPath,
        ['--import', standIn(files), 'tools/check/checklist.ts', '--public-data', '--verbose'],
        { cwd: ROOT, encoding: 'utf8' },
      );
      expect(run.stdout, run.stderr).toMatch(/^PUBLIC DESIGN DATA \d{3} checks, /m);
      expect(run.stdout).toMatch(/^passed credits_line$/m);
      // the generated proof is still judged, and fails the run
      expect(run.stdout).toMatch(solverProblem);
      expect(run.stdout).toMatch(/^UNPROVEN calm_start /m);
      expect(run.status).toBe(1);
      // every other named check holds: a check's name is in small letters and is followed by its reason
      const failed = [...run.stdout.matchAll(/^UNPROVEN ([a-z]\w*) .*$/gm)].filter(
        (m) => !FROM_OUTPUTS.includes(m[1]!),
      );
      expect(failed.map((m) => m[0])).toEqual([]);
      expect(run.stdout).not.toMatch(/Expected six starters|public sample credit/);
    },
    60_000,
  );
});
