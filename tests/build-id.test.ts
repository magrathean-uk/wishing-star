import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildId } from '../tools/release/build-id.ts';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'build-id-'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();

it('names the commit of the workflow run', () => {
  expect(buildId(dir, '0123456789abcdef0123456789abcdef01234567')).toBe('0123456789ab');
});
it('names the checked-out commit and says when files differ from it', () => {
  expect(buildId(dir, '')).toBe('unknown');
  git('init', '-q');
  writeFileSync(join(dir, 'a.txt'), 'one');
  git('add', '.');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'a',
  );
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'tag', '-am', 'v', 'v1');
  const id = git('rev-parse', 'HEAD').slice(0, 12);
  expect(buildId(dir, 'not a commit')).toBe(id);
  writeFileSync(join(dir, 'a.txt'), 'two');
  expect(buildId(dir, '')).toBe(`${id}-dirty`);
});
