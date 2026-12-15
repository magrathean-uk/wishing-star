// Assembles release/Amelia and the Wishing Star/.
// Usage: node tools/release/build.ts [--stub] [--skip-build] [--windows-only] [--build <n>] [--notes <file>] [--gift-dir <empty directory>]
// --windows-only  skip the Mac program, its launcher and the players seed (a Linux box can build the Windows folder;
//                 a Windows machine needs only that part)
//   --build n      a build number for G (phase 2 hands him a build at every step); written into VERSION.txt
//   --notes file   a few lines on what is new and where to look; copied in as WHAT_IS_NEW.txt
import { execFileSync } from 'node:child_process';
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

// 1. The game files.
let gameSource = dist;
const scratch = mkdtempSync(join(tmpdir(), 'ellie-release-'));
let giftStage = '';
try {
  if (stub) {
    gameSource = join(scratch, 'dist');
    mkdirSync(gameSource, { recursive: true });
    writeFileSync(join(gameSource, 'index.html'), '<!doctype html><title>stub</title><p>stub</p>\n');
    writeFileSync(join(gameSource, 'personal.json'), '{ "hero": "Stub" }\n');
  } else if (!skipBuild) {
    run('npm', ['run', 'build']);
  }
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
    mkdirSync(out, { recursive: true });
    // The launcher keeps saves in data. Leave that directory in place, including while a rebuild is in progress.
    for (const name of readdirSync(out)) {
      if (name !== 'data') rmSync(join(out, name), { recursive: true, force: true });
    }
    cpSync(gameSource, join(out, 'game'), { recursive: true });
  }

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

  // 5. Version.
  let commit = 'unknown';
  try {
    commit = run('git', ['rev-parse', 'HEAD']).trim();
    if (run('git', ['status', '--porcelain']).trim()) commit += ' (with uncommitted changes)';
  } catch {}
  writeFileSync(
    join(out, 'VERSION.txt'),
    `Amelia and the Wishing Star\n${buildNo ? `Build: ${buildNo}\n` : ''}Commit: ${commit}\nBuilt: ${new Date().toISOString()}${stub ? '\nSTUB BUILD\n' : '\n'}`,
  );
  if (notes) cpSync(resolve(notes), join(out, 'WHAT_IS_NEW.txt'));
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
  }
  console.log(`Release written to ${destination}`);
} finally {
  if (giftStage) rmSync(giftStage, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
}
