// The release build, run for real in a temporary copy of the repo (it builds and signs the Mac program, so it is slow):
// a rebuild keeps the release's saved data, also when it fails, and the players-mode seed is copied when it is there
// (private, owner only) and not needed when it is not.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'ws-release-data-')));
const release = join(fixture, 'release', 'Amelia and the Wishing Star');
const save = join(release, 'data', 'home', 'slot1.json');
const player = join(release, 'data', 'saves', 'p1.json');
const tools = join(fixture, 'tools', 'release');
const seed = join(tools, 'players-seed.json');

mkdirSync(tools, { recursive: true });
for (const file of ['build.ts', 'server.js', 'room.js', 'launcher.command.txt', 'launcher.bat.txt', 'play-server.ps1'])
  cpSync(resolve('tools', 'release', file), join(tools, file));
cpSync(resolve('README_FOR_DAD.md'), join(fixture, 'README_FOR_DAD.md'));
mkdirSync(join(release, 'data', 'home'), { recursive: true });
mkdirSync(join(release, 'data', 'saves'), { recursive: true });
writeFileSync(save, '{"day":7}');
writeFileSync(player, '{"day":9}');
writeFileSync(seed, '{"synthetic":true}\n');
const build = () => spawnSync(process.execPath, [join(tools, 'build.ts'), '--stub'], { encoding: 'utf8' });
const rebuild = () =>
  spawnSync(process.execPath, [join(tools, 'build.ts'), '--stub', '--windows-only'], { encoding: 'utf8' });
const savesKept = () => {
  expect(readFileSync(save, 'utf8')).toBe('{"day":7}');
  expect(readFileSync(player, 'utf8')).toBe('{"day":9}');
};
afterAll(() => rmSync(fixture, { recursive: true, force: true }));

// Release assembly builds and signs the Mac executable. Three builds, one after another: generous for a busy machine.
it.runIf(process.platform === 'darwin')(
  'keeps saved data through good and failed rebuilds, and builds with or without the players seed',
  () => {
    const result = build();
    expect(result.status, result.stderr).toBe(0);
    savesKept();
    expect(existsSync(join(release, 'Play Ellie.command'))).toBe(true);
    expect(readFileSync(join(release, 'players-seed.json'), 'utf8')).toBe('{"synthetic":true}\n');
    expect(statSync(join(release, 'players-seed.json')).mode & 0o777).toBe(0o600);

    const launcher = readFileSync(join(tools, 'launcher.command.txt'));
    rmSync(join(tools, 'launcher.command.txt'));
    const failed = build();
    expect(failed.status).not.toBe(0);
    savesKept();
    expect(existsSync(join(release, 'Play Ellie.command'))).toBe(true);

    // the public copy has no seed: home mode needs none
    writeFileSync(join(tools, 'launcher.command.txt'), launcher);
    rmSync(seed);
    const bare = build();
    expect(bare.status, bare.stderr).toBe(0);
    savesKept();
    expect(existsSync(join(release, 'Play Ellie.command'))).toBe(true);
    expect(existsSync(join(release, 'Play Ellie.bat'))).toBe(true);
    expect(existsSync(join(release, 'players-seed.json'))).toBe(false);
  },
  240_000,
);

it('stages a fresh Windows gift from an allowlisted dist and refuses an occupied or linked destination', () => {
  const dist = join(fixture, 'dist');
  for (const dir of ['assets', 'icons', 'data']) mkdirSync(join(dist, dir), { recursive: true });
  for (const [name, contents] of Object.entries({
    'index.html': 'index',
    'personal.json': '{"hero":"private"}',
    'manifest.webmanifest': '{}',
    'assets/game.js': 'game',
    'assets/portrait.webp': 'picture',
    'assets/.DS_Store': 'metadata',
    'assets/password.txt': 'secret',
    'icons/icon.png': 'icon',
    'data/slot1.json': 'save',
    'players-seed.json': 'seed',
  }))
    writeFileSync(join(dist, name), contents);
  const destination = join(fixture, 'gift');
  const gift = (path: string) =>
    spawnSync(process.execPath, [join(tools, 'build.ts'), '--skip-build', '--gift-dir', path], { encoding: 'utf8' });
  const result = gift(destination);
  expect(result.status, result.stderr).toBe(0);
  expect(readFileSync(join(destination, 'game/personal.json'), 'utf8')).toBe('{"hero":"private"}');
  expect(readFileSync(join(destination, 'game/assets/game.js'), 'utf8')).toBe('game');
  for (const name of [
    'game/data',
    'game/players-seed.json',
    'game/assets/.DS_Store',
    'game/assets/password.txt',
    'players-seed.json',
    'play-server',
    'Play Ellie.command',
    'data',
  ])
    expect(existsSync(join(destination, name)), name).toBe(false);
  expect(readFileSync(join(destination, 'Play Ellie.bat'), 'utf8')).toContain('WS_GIFT_PROFILE=1');
  expect(gift(dist).status).not.toBe(0);
  expect(readFileSync(join(dist, 'index.html'), 'utf8')).toBe('index');
  const empty = join(fixture, 'empty-gift');
  mkdirSync(empty);
  expect(gift(empty).status).toBe(0);
  expect(existsSync(join(empty, 'Play Ellie.bat'))).toBe(true);
  const broken = join(fixture, 'broken-gift');
  symlinkSync(join(dist, 'index.html'), join(dist, 'assets', 'linked.js'));
  expect(gift(broken).status).not.toBe(0);
  expect(existsSync(broken)).toBe(false);
  expect(readdirSync(fixture).filter((name) => name.startsWith('.wishing-star-gift-'))).toEqual([]);
  const before = readFileSync(join(destination, 'VERSION.txt'), 'utf8');
  expect(gift(destination).status).not.toBe(0);
  expect(readFileSync(join(destination, 'VERSION.txt'), 'utf8')).toBe(before);
  const link = join(fixture, 'gift-link');
  symlinkSync(destination, link, 'dir');
  expect(gift(link).status).not.toBe(0);
  expect(readFileSync(join(destination, 'VERSION.txt'), 'utf8')).toBe(before);
});

it('keeps existing home and player data on an ordinary Windows-only rebuild', () => {
  const result = spawnSync(process.execPath, [join(tools, 'build.ts'), '--stub', '--windows-only'], {
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
  savesKept();
  expect(existsSync(join(release, 'Play Ellie.bat'))).toBe(true);
});

it('leaves the old release as it was when a rebuild fails', () => {
  expect(rebuild().status).toBe(0);
  const files = readdirSync(release).sort();
  const version = readFileSync(join(release, 'VERSION.txt'), 'utf8');
  const launcher = join(tools, 'launcher.bat.txt');
  const text = readFileSync(launcher);
  rmSync(launcher);
  try {
    expect(rebuild().status).not.toBe(0);
  } finally {
    writeFileSync(launcher, text);
  }
  savesKept();
  expect(readdirSync(release).sort()).toEqual(files);
  expect(readFileSync(join(release, 'VERSION.txt'), 'utf8')).toBe(version);
  expect(existsSync(join(release, 'game', 'index.html'))).toBe(true);
  expect(readdirSync(join(fixture, 'release'))).toEqual(['Amelia and the Wishing Star']);
});

it('keeps an edited personal.json on a rebuild, and never loses the text it does not use', () => {
  const words = join(release, 'game', 'personal.json');
  const version = join(release, 'VERSION.txt');
  const stub = '{ "hero": "Stub" }\n';
  const copies = (kind: string) =>
    readdirSync(release)
      .filter((name) => name.startsWith('personal-') && name.endsWith(`-${kind}.json`))
      .map((name) => readFileSync(join(release, name), 'utf8'));
  rmSync(words, { force: true });
  expect(rebuild().status).toBe(0);
  expect(readFileSync(words, 'utf8')).toBe(stub);

  // words that an earlier build put there and nobody edited: the new ones replace them
  const earlier = '{ "hero": "Earlier" }\n';
  const hash = createHash('sha256').update(earlier).digest('hex');
  writeFileSync(words, earlier);
  writeFileSync(version, readFileSync(version, 'utf8').replace(/[0-9a-f]{64}/, hash));
  expect(rebuild().status).toBe(0);
  expect(readFileSync(words, 'utf8')).toBe(stub);
  expect(copies('replaced')).toEqual([earlier]);

  // edited words stay, also on the build after that
  const edited = '{ "hero": "Edited" }\n';
  writeFileSync(words, edited);
  for (let i = 0; i < 2; i++) {
    const result = rebuild();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      'Kept the edited game/personal.json. Not used: the stub personal.json. To use it, copy',
    );
    expect(readFileSync(words, 'utf8')).toBe(edited);
    expect(copies('not-used')).toEqual([stub]);
    expect(copies('replaced')).toEqual([earlier]);
  }

  // a release from before the hash was recorded
  writeFileSync(version, readFileSync(version, 'utf8').replace(/^.*[0-9a-f]{64}\n/m, ''));
  expect(rebuild().status).toBe(0);
  expect(readFileSync(words, 'utf8')).toBe(edited);

  // the example that such a release brought was never edited, so it does not stay
  writeFileSync(version, readFileSync(version, 'utf8').replace(/^.*[0-9a-f]{64}\n/m, ''));
  const script = join(tools, 'build.ts');
  const text = readFileSync(script, 'utf8');
  writeFileSync(script, text.replace(/(firstExample = ')[0-9a-f]{64}/, `$1${hash}`));
  writeFileSync(words, earlier);
  try {
    expect(rebuild().status).toBe(0);
  } finally {
    writeFileSync(script, text);
  }
  expect(readFileSync(words, 'utf8')).toBe(stub);
  savesKept();
});

it('stops when an earlier swap was cut off, and names the folder that holds the old release', () => {
  expect(rebuild().status).toBe(0);
  const stopped = join(fixture, 'release', '.wishing-star-release-cutoff');
  mkdirSync(join(stopped, 'old'), { recursive: true });
  const result = rebuild();
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(join(stopped, 'old'));
  expect(existsSync(join(stopped, 'old'))).toBe(true);
  rmSync(stopped, { recursive: true, force: true });
  savesKept();
});

it('takes changed line endings for no edit, and keeps the recorded hash through a build that has no words', () => {
  const words = join(release, 'game', 'personal.json');
  const version = join(release, 'VERSION.txt');
  const stub = '{ "hero": "Stub" }\n';
  const plain = '{\n  "hero": "Plain"\n}\n';
  const hash = createHash('sha256').update(plain).digest('hex');
  rmSync(words, { force: true });
  expect(rebuild().status).toBe(0);

  const windows = plain.replaceAll('\n', '\r\n');
  writeFileSync(words, windows);
  writeFileSync(version, readFileSync(version, 'utf8').replace(/[0-9a-f]{64}/, hash));
  const dist = join(fixture, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'index');
  const bare = spawnSync(process.execPath, [join(tools, 'build.ts'), '--skip-build', '--windows-only'], {
    encoding: 'utf8',
  });
  rmSync(dist, { recursive: true, force: true });
  expect(bare.status, bare.stderr).toBe(0);
  expect(readFileSync(words, 'utf8')).toBe(windows);
  expect(readFileSync(version, 'utf8')).toContain(hash);

  // nobody edited those words, so the next build with words of its own replaces them
  const result = rebuild();
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('Replaced game/personal.json.');
  expect(readFileSync(words, 'utf8')).toBe(stub);
  savesKept();
});

it('stops while another build is running, and clears the folder of one that was killed', () => {
  const beside = join(fixture, 'release');
  const running = join(beside, `.wishing-star-release-${process.pid}-other`);
  mkdirSync(join(running, 'new'), { recursive: true });
  const refused = rebuild();
  expect(refused.status).not.toBe(0);
  expect(refused.stderr).toContain(`Another build is running (process ${process.pid})`);
  expect(existsSync(join(running, 'new'))).toBe(true);
  rmSync(running, { recursive: true, force: true });

  const ended = spawnSync(process.execPath, ['--version']).pid;
  mkdirSync(join(beside, `.wishing-star-release-${ended}-killed`, 'new'), { recursive: true });
  const result = rebuild();
  expect(result.status, result.stderr).toBe(0);
  expect(readdirSync(beside)).toEqual(['Amelia and the Wishing Star']);
  savesKept();
});

// The stand-in for npm sends the signal, so it always arrives while the build waits for the game to be built.
it.runIf(process.platform !== 'win32')('leaves no folder behind and the old release in place after Ctrl-C', () => {
  expect(rebuild().status).toBe(0);
  const version = readFileSync(join(release, 'VERSION.txt'), 'utf8');
  const bin = join(fixture, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\nkill -INT "$PPID"\n');
  chmodSync(join(bin, 'npm'), 0o755);
  const result = spawnSync(process.execPath, [join(tools, 'build.ts'), '--windows-only'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  expect(result.signal).toBe(null);
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Stopped before the end');
  expect(readdirSync(join(fixture, 'release'))).toEqual(['Amelia and the Wishing Star']);
  expect(readFileSync(join(release, 'VERSION.txt'), 'utf8')).toBe(version);
  savesKept();
});
