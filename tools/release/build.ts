// Assembles release/Amelia and the Wishing Star/.
// Usage: node tools/release/build.ts [--stub] [--skip-build] [--windows-only] [--build <n>] [--notes <file>] [--gift-dir <empty directory>]
// --windows-only  skip the Mac program, its launcher and the players seed (a Linux box can build the Windows folder;
//                 a Windows machine needs only that part)
//   --build n      a build number for G (phase 2 hands him a build at every step); written into VERSION.txt
//   --notes file   a few lines on what is new and where to look; copied in as WHAT_IS_NEW.txt
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  lstatSync,
  readdirSync,
  renameSync,
  rmdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const args = new Set(argv);
const opt = (name: string): string => (argv.includes(name) ? (argv[argv.indexOf(name) + 1] ?? '') : '');
const buildNo = opt('--build');
const notes = opt('--notes');
const stub = args.has('--stub');
const skipBuild = args.has('--skip-build');
const giftDir = args.has('--gift-dir') ? opt('--gift-dir') : '';
if (args.has('--gift-dir') && (!giftDir || giftDir.startsWith('--'))) throw new Error('--gift-dir needs a path');
const windowsOnly = args.has('--windows-only') || !!giftDir;
const destination = giftDir ? resolve(giftDir) : join(repo, 'release', 'Amelia and the Wishing Star');
let out = destination;
const dist = join(repo, 'dist');

function run(cmd: string, argv: string[], cwd = repo): string {
  return execFileSync(cmd, argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

// A gift is a new folder, never an in-place update. Check every existing path component for links.
if (giftDir) {
  let part = parse(out).root;
  for (const component of out
    .slice(part.length)
    .split(/[\\/]+/)
    .filter(Boolean)) {
    part = join(part, component);
    try {
      if (lstatSync(part).isSymbolicLink()) throw new Error(`Gift path contains a symlink: ${part}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  if (existsSync(out) && (!lstatSync(out).isDirectory() || readdirSync(out).length))
    throw new Error('Gift destination must be an empty directory');
  if (out === dist || out.startsWith(dist + sep) || dist.startsWith(out + sep))
    throw new Error('Gift destination must not overlap dist');
}

// Ask this Node itself before the slow work starts: one without the option answers "bad option", and one that has it
// only reports that the file is missing. process.allowedNodeEnvironmentFlags would not do: it lists just the options
// that NODE_OPTIONS may hold.
if (!windowsOnly) {
  const probe = spawnSync(process.execPath, ['--build-sea', join(repo, 'no-such-config.json')], { encoding: 'utf8' });
  if (probe.stderr?.includes('bad option')) {
    console.error(`The Mac program needs a newer Node: ${process.version} does not have the --build-sea option.`);
    process.exit(1);
  }
}

// Copy only browser runtime files. Ignore metadata and reject links and special files.
const runtimeExtensions = new Set([
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webp',
  '.avif',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.woff',
  '.woff2',
  '.wasm',
  '.mp3',
  '.ogg',
  '.wav',
  '.ico',
]);
function copyRuntime(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (
      entry.name.startsWith('.') ||
      /^(?:data|history|players?-seed|passwords?|roster|slot[123])(?:[.\-_]|$)/i.test(entry.name)
    )
      continue;
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink in gift game files: ${from}`);
    if (entry.isDirectory()) copyRuntime(from, to);
    else if (entry.isFile() && runtimeExtensions.has(extname(entry.name).toLowerCase())) cpSync(from, to);
    else if (!entry.isFile()) throw new Error(`Unsupported gift game file: ${from}`);
  }
}

// The words of the release. The owner may edit game/personal.json there, so VERSION.txt records the hash of the file
// that the build brought: a released file with another hash was edited and stays in use.
const wordsLine = 'Built personal.json: sha256 ';
const keptWords = /^personal-.*\.json$/;
// The example that every release before the hash line brought. Unedited, it must not stay in place of real letters.
const firstExample = '3c649b0bcd373cc6b4894d4c6e73e21fdb5a344ca1374b614cb8bb22e98a3058';
const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');
/** The same words with plain line endings: Git and some editors on Windows change only those. */
const plainEnds = (bytes: Buffer): Buffer => Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
const windowsEnds = (bytes: Buffer): Buffer =>
  Buffer.from(plainEnds(bytes).toString('latin1').replaceAll('\n', '\r\n'), 'latin1');
const readIfThere = (file: string): Buffer | null => (existsSync(file) ? readFileSync(file) : null);
/** What happened to the words, printed once the release is in place. */
let wordsNote = '';

/** Chooses the words for the staged release, and returns the line for VERSION.txt. */
function settleWords(): string {
  const staged = join(out, 'game', 'personal.json');
  const built = readIfThere(staged);
  const line = built ? `${wordsLine}${sha256(built)}\n` : '';
  const released = giftDir ? null : readIfThere(join(destination, 'game', 'personal.json'));
  if (!released || (built && plainEnds(released).equals(plainEnds(built)))) return line;
  const recorded = (readIfThere(join(destination, 'VERSION.txt'))?.toString('utf8') ?? '').split(/\r?\n/);
  const edited = ![released, plainEnds(released), windowsEnds(released)]
    .map(sha256)
    .some((hash) => hash === firstExample || recorded.includes(wordsLine + hash));
  if (edited || !built) writeFileSync(staged, released);
  if (!built) {
    wordsNote = 'Kept game/personal.json: this build has none.';
    // The hash stays with the file, or the next build would take words that nobody edited for edited ones.
    return recorded
      .filter((entry) => entry.startsWith(wordsLine))
      .map((entry) => `${entry}\n`)
      .join('');
  }
  // The text that is not used goes beside game/, where the web server cannot hand it out. One copy of each is enough.
  const unused = edited ? built : released;
  let copy = '';
  for (const name of readdirSync(destination))
    if (keptWords.test(name) && readFileSync(join(destination, name)).equals(unused)) copy = name;
  if (!copy) {
    const stamp = new Date().toISOString().replace(/[-:.]/g, '');
    copy = `personal-${stamp}-${edited ? 'not-used' : 'replaced'}.json`;
    writeFileSync(join(out, copy), unused);
  }
  let source = 'src/data/personal.json';
  if (stub) source = 'the stub personal.json';
  else if (skipBuild) source = 'dist/personal.json';
  else if (existsSync(join(repo, 'src/data/personal.local.json'))) source = 'src/data/personal.local.json';
  wordsNote = edited
    ? `Kept the edited game/personal.json. Not used: ${source}. To use it, copy ${copy} over game/personal.json.`
    : `Replaced game/personal.json. The old text is in ${copy}.`;
  return line;
}

/** Swaps the staged files in. The saves in data and the kept words never move. A failed step puts the old ones back. */
function swapIn(): void {
  const old = join(releaseStage, 'old');
  mkdirSync(old);
  mkdirSync(destination, { recursive: true });
  const moved: [from: string, to: string][] = [];
  const move = (from: string, to: string): void => {
    renameSync(from, to);
    moved.push([from, to]);
  };
  try {
    for (const name of readdirSync(destination))
      if (name !== 'data' && !keptWords.test(name)) move(join(destination, name), join(old, name));
    for (const name of readdirSync(out)) move(join(out, name), join(destination, name));
  } catch (error) {
    // The staging folder holds the only copy of the old release now, so it may be removed only after all is back.
    const stage = releaseStage;
    releaseStage = '';
    for (const [from, to] of moved.reverse()) renameSync(to, from);
    releaseStage = stage;
    throw error;
  }
}

// Ctrl-C and a closed window only leave a note, so that `finally` clears the staging folders and nothing stops the swap
// half way. The steps between two checkpoints never wait, so the note is read at the next one.
let stopped = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    stopped = true;
  });
async function checkpoint(): Promise<void> {
  // two turns of the event loop: a signal is delivered between them
  for (let i = 0; i < 2; i++) await new Promise((next) => setImmediate(next));
  if (stopped) throw new Error('Stopped before the end: nothing was changed.');
}

// Every build keeps a folder beside the release while it runs, with its process number in the name. The next one can
// see by it that another is still at work, or that one was killed and left its folder behind.
const stagePrefix = '.wishing-star-release-';
function isRunning(pid: number): boolean {
  if (pid === process.pid) return false; // an old folder with the number that this build has now
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
/** Makes this build's folder, and then looks for others, so that of two builds started together one sees the other. */
function claimStage(): void {
  const parent = join(repo, 'release');
  mkdirSync(parent, { recursive: true });
  releaseStage = mkdtempSync(join(parent, `${stagePrefix}${process.pid}-`));
  for (const name of readdirSync(parent)) {
    const other = join(parent, name);
    if (!name.startsWith(stagePrefix) || other === releaseStage) continue;
    // First of all, because this folder can hold the only copy of the old release: nobody may be told to remove it.
    if (existsSync(join(other, 'old'))) {
      if (giftDir) continue;
      throw new Error(
        `An earlier build was stopped while it swapped the release. Put back what you need from ${join(other, 'old')}, then remove that folder.`,
      );
    }
    const pid = Number(/^(\d+)-/.exec(name.slice(stagePrefix.length))?.[1] ?? 0);
    if (pid && isRunning(pid))
      throw new Error(
        `Another build is running (process ${pid}). Wait until it has finished. If none is running, remove ${other}.`,
      );
    // A folder that cannot be removed only takes up space.
    if (pid)
      try {
        rmSync(other, { recursive: true, force: true });
      } catch {}
  }
}

// 1. The game files.
let gameSource = dist;
const scratch = mkdtempSync(join(tmpdir(), 'ellie-release-'));
let giftStage = '';
let releaseStage = '';
try {
  claimStage();
  if (stub) {
    gameSource = join(scratch, 'dist');
    mkdirSync(gameSource, { recursive: true });
    writeFileSync(join(gameSource, 'index.html'), '<!doctype html><title>stub</title><p>stub</p>\n');
    writeFileSync(join(gameSource, 'personal.json'), '{ "hero": "Stub" }\n');
  } else if (!skipBuild) {
    run('npm', ['run', 'build']);
  }
  await checkpoint();
  if (!existsSync(join(gameSource, 'index.html')))
    throw new Error('dist/index.html is missing: run npm run build, or use --stub');

  if (giftDir) {
    if (
      existsSync(destination) &&
      (lstatSync(destination).isSymbolicLink() ||
        !lstatSync(destination).isDirectory() ||
        readdirSync(destination).length)
    )
      throw new Error('Gift destination must be an empty directory');
    mkdirSync(dirname(destination), { recursive: true });
    giftStage = mkdtempSync(join(dirname(destination), '.wishing-star-gift-'));
    out = giftStage;
    const game = join(out, 'game');
    mkdirSync(game);
    for (const name of ['index.html', 'personal.json', 'manifest.webmanifest']) {
      const file = join(gameSource, name);
      if (!lstatSync(file).isFile()) throw new Error(`Missing gift game file: ${name}`);
      cpSync(file, join(game, name));
    }
    for (const name of ['assets', 'icons']) {
      const dir = join(gameSource, name);
      if (!lstatSync(dir).isDirectory()) throw new Error(`Missing gift game directory: ${name}`);
      copyRuntime(dir, join(game, name));
    }
  } else {
    // Build beside the old release, on the same disk, so that a failure leaves the old one as it was.
    out = join(releaseStage, 'new');
    mkdirSync(out);
    cpSync(gameSource, join(out, 'game'), { recursive: true });
  }

  await checkpoint();
  if (!windowsOnly) {
    // 2. The server as one executable (Node single-executable application).
    const seaConfig = join(scratch, 'sea-config.json');
    const exe = join(out, 'play-server');
    // A single-executable program can require only Node's own modules, so the room (package 66) is put inside the
    // server's text in place of its require: one script, the same code.
    const serverText = readFileSync(join(repo, 'tools', 'release', 'server.js'), 'utf8');
    const roomText = readFileSync(join(repo, 'tools', 'release', 'room.js'), 'utf8');
    const need = "require('./room.js')";
    if (serverText.split(need).length !== 2) throw new Error(`server.js must hold ${need} exactly once`);
    // a function, so a $ in the room's text is never read as a replacement pattern
    const packed = serverText.replace(
      need,
      () =>
        `((() => { const module = { exports: {} }; ${roomText.replace(/^'use strict';/m, '')}\n return module.exports; })())`,
    );
    const packedMain = join(scratch, 'play-server.js');
    writeFileSync(packedMain, packed);
    writeFileSync(
      seaConfig,
      JSON.stringify({
        main: packedMain,
        output: exe,
        disableExperimentalSEAWarning: true,
      }),
    );
    run(process.execPath, ['--build-sea', seaConfig]);
    chmodSync(exe, 0o755);
    run('codesign', ['--force', '--sign', '-', exe]);

    // 2b. Players mode (D67): her fixed password, read by the server on its first start with --players. It sits beside
    // the program, never inside game/, so the web server cannot hand it out and the bundle never holds it.
    const playersSeed = join(repo, 'tools', 'release', 'players-seed.json');
    if (existsSync(playersSeed)) {
      cpSync(playersSeed, join(out, 'players-seed.json'));
      chmodSync(join(out, 'players-seed.json'), 0o600);
    } else console.warn('No players-seed.json: home mode works; players mode needs one before its first start.');

    // 3. Launcher.
    const launcher = join(out, 'Play Ellie.command');
    writeFileSync(launcher, readFileSync(join(repo, 'tools', 'release', 'launcher.command.txt')));
    chmodSync(launcher, 0o755);
  }

  // 3b. Windows: the same folder starts with a double-click on Play Ellie.bat (PowerShell file server, nothing to install).
  cpSync(join(repo, 'tools', 'release', 'play-server.ps1'), join(out, 'play-server.ps1'));
  if (giftDir) {
    writeFileSync(
      join(out, 'Play Ellie.bat'),
      '@echo off\r\nsetlocal\r\ntitle Play Ellie - leave this window open\r\nset WS_GIFT_PROFILE=1\r\nset "WS_DATA="\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0play-server.ps1"\r\nif errorlevel 1 pause\r\n',
    );
  } else cpSync(join(repo, 'tools', 'release', 'launcher.bat.txt'), join(out, 'Play Ellie.bat'));

  // 4. Notes for Dad.
  cpSync(join(repo, 'README_FOR_DAD.md'), join(out, 'README_FOR_DAD.md'));

  // 5. The words, and the version. The words come last, so that an edit made during a slow build still counts.
  if (notes) cpSync(resolve(notes), join(out, 'WHAT_IS_NEW.txt'));
  let commit = 'unknown';
  try {
    commit = run('git', ['rev-parse', 'HEAD']).trim();
    if (run('git', ['status', '--porcelain']).trim()) commit += ' (with uncommitted changes)';
  } catch {}
  await checkpoint();
  const words = settleWords();
  writeFileSync(
    join(out, 'VERSION.txt'),
    `Amelia and the Wishing Star\n${buildNo ? `Build: ${buildNo}\n` : ''}Commit: ${commit}\nBuilt: ${new Date().toISOString()}${stub ? '\nSTUB BUILD\n' : '\n'}${words}`,
  );
  if (giftDir) {
    if (existsSync(destination)) {
      if (
        lstatSync(destination).isSymbolicLink() ||
        !lstatSync(destination).isDirectory() ||
        readdirSync(destination).length
      )
        throw new Error('Gift destination must be an empty directory');
      rmdirSync(destination);
    }
    renameSync(giftStage, destination);
    giftStage = '';
  } else swapIn();
  console.log(`Release written to ${destination}`);
  if (wordsNote) console.log(wordsNote);
} finally {
  if (giftStage) rmSync(giftStage, { recursive: true, force: true });
  if (releaseStage) rmSync(releaseStage, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
}
