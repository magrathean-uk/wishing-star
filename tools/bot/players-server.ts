// Isolated hosted browser checks. Never reuse the installed roster or serve a build's personal file.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { constants, copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

export const greeting = 'Welcome, test player!';

export async function startPlayers(dist: string, port: number) {
  const work = mkdtempSync(join(tmpdir(), 'ws-players-'));
  const clean = () => rmSync(work, { recursive: true, force: true });
  const game = join(work, 'game');
  try {
    writeFileSync(join(work, 'package.json'), JSON.stringify({ type: 'commonjs' }));
    for (const file of ['server.js', 'room.js'])
      copyFileSync(join(import.meta.dirname, '../release', file), join(work, file));
    cpSync(resolve(dist), game, {
      recursive: true,
      mode: constants.COPYFILE_FICLONE,
      filter: (file) => basename(file).toLowerCase() !== 'personal.json',
    });
    writeFileSync(
      join(game, 'personal.json'),
      JSON.stringify({
        names: { ellie: 'Test hero' },
        greeting1: greeting,
        letters: {
          finale: { from: 'Test', pages: ['Test letter'] },
          dad_finale: { from: 'Test', pages: ['Personal synthetic letter marker'] },
        },
      }),
    );
    writeFileSync(join(work, 'players-seed.json'), JSON.stringify({ heroPassword: randomBytes(2).toString('hex') }));
  } catch (error) {
    clean();
    throw error;
  }
  let child: ReturnType<typeof spawn>;
  let closed: Promise<unknown>;
  const start = async () => {
    child = spawn(process.execPath, [join(work, 'server.js'), '--players'], {
      env: { ...process.env, WS_PORT: String(port), WS_HOST: '127.0.0.1', WS_DATA: join(work, 'data') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    closed = once(child, 'close').catch(() => undefined);
    await new Promise<void>((done, fail) => {
      const timer = setTimeout(() => fail(new Error('Timed out starting disposable players server')), 15000);
      let log = '';
      child.stdout!.on('data', (data) => {
        log += String(data);
        if (log.includes('is running at')) {
          clearTimeout(timer);
          done();
        }
      });
      child.stderr!.resume();
      child.once('error', fail);
      child.once('close', () => {
        clearTimeout(timer);
        fail(new Error('Players server stopped before startup'));
      });
    });
  };
  const kill = () => {
    if (child.exitCode === null && !child.killed) child.kill();
  };
  process.once('exit', kill);
  const stop = async () => {
    kill();
    await closed;
    process.off('exit', kill);
    clean();
  };
  try {
    await start();
    const pw: Record<string, string> = {};
    for (const line of readFileSync(join(work, 'data', 'PASSWORDS.txt'), 'utf8')
      .trim()
      .split('\n')) {
      const [who, p] = line.split(': ');
      pw[who === 'Top of the list' ? 'hero' : `p${who!.replace('Player ', '')}`] = p!;
    }
    if (!pw.hero || Object.keys(pw).length !== 11) throw new Error('Unexpected first-start roster');
    /** `between` runs while the server is down: for a change to files that it would write over. */
    const restart = async (between?: () => void) => {
      kill();
      await closed;
      between?.();
      await start();
    };
    return { work, pw, stop, restart };
  } catch (error) {
    await stop();
    throw error;
  }
}
