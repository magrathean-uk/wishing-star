import { execFileSync } from 'node:child_process';

/** The commit a build is made from, by its first 12 characters; `-dirty` when files differ from it; else `unknown`. */
export function buildId(root: string, sha = process.env.GITHUB_SHA): string {
  if (sha && /^[0-9a-f]{40}$/.test(sha)) return sha.slice(0, 12);
  try {
    const args = ['describe', '--always', '--dirty', '--abbrev=12', '--exclude=*'];
    const out = execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return /^[0-9a-f]{12,40}(-dirty)?$/.test(out) ? out : 'unknown';
  } catch {
    // (a folder without Git, or a machine without it)
    return 'unknown';
  }
}
