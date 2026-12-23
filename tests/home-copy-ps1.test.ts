// Package 81 (D87): the Windows launcher's server (tools/release/play-server.ps1) keeps the second copy of every save
// too. The same cases as home-copy-server.test.ts, run against the real script under pwsh (PowerShell 7 on this Mac;
// the laptop has Windows PowerShell 5.1, which this cannot prove). Skipped when pwsh is not installed.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../tools/release/play-server.ps1');
const START_TIMEOUT_MS = 45_000;
const PWSH = ['/opt/homebrew/bin/pwsh', '/usr/local/bin/pwsh', 'pwsh'].find(
  (p) => spawnSync(p, ['-NoProfile', '-Command', '1'], { stdio: 'ignore' }).status === 0,
);
if (!PWSH) console.warn('home-copy-ps1: pwsh is not installed, so the Windows server tests are skipped');
let PORT = 0;
const dir = mkdtempSync(join(tmpdir(), 'ws-home-ps1-'));
const data = join(dir, 'data');
const hist = join(data, 'home', 'history');
let proc: ChildProcess | undefined;
let base = '';

const save = (extra: Record<string, unknown> = {}) => JSON.stringify({ v: 3, hero: 'ellie', ...extra });
const put = async (n: number | string, body: string) => {
  const revision = (await get(n)).headers.get('etag') ?? '"empty"';
  return fetch(`${base}api/home/save/${n}`, { method: 'PUT', headers: { 'If-Match': revision }, body });
};
const get = (n: number | string) => fetch(`${base}api/home/save/${n}`);
const del = async (n: number | string) => {
  const revision = (await get(n)).headers.get('etag') ?? '"empty"';
  return fetch(`${base}api/home/save/${n}`, { method: 'DELETE', headers: { 'If-Match': revision } });
};
const histFiles = (n: number) => readdirSync(hist).filter((f) => f.startsWith(`slot${n}-`));
const slotFile = (n: number) => join(data, 'home', `slot${n}.state.json`);
const slotText = (n: number) => JSON.parse(readFileSync(slotFile(n), 'utf8')).text as string;

async function start(): Promise<void> {
  if (!PWSH) throw new Error('PowerShell is unavailable');
  proc = spawn(PWSH, ['-NoProfile', '-File', join(dir, 'play-server.ps1'), '-Port', String(PORT), '-NoBrowser'], {
    env: { ...process.env, WS_DATA: data },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const capture = (data: Buffer) => {
    output = (output + data.toString()).slice(-4000);
  };
  proc.stdout!.on('data', capture);
  proc.stderr!.on('data', capture);
  let spawnError: Error | undefined;
  proc.on('error', (error) => {
    spawnError = error;
  });
  const deadline = performance.now() + START_TIMEOUT_MS;
  while (performance.now() < deadline) {
    if (spawnError || proc.exitCode !== null || proc.signalCode !== null)
      throw new Error(`PowerShell server exited before starting on port ${PORT}: ${spawnError ?? output}`);
    try {
      if (
        output.includes('game is open in your browser') &&
        (await fetch(base, { signal: AbortSignal.timeout(1000) })).status === 200
      )
        return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`PowerShell server did not start on port ${PORT}: ${output}`);
}
async function stop(): Promise<void> {
  if (proc && proc.exitCode === null && proc.signalCode === null) {
    await new Promise<void>((ok) => {
      proc!.once('exit', () => ok());
      proc!.kill('SIGTERM');
    });
  }
}

beforeAll(async () => {
  if (!PWSH) return;
  PORT = await new Promise<number>((ok, fail) => {
    const server = createServer();
    server.on('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      server.close((error) => (error ? fail(error) : ok(port)));
    });
  });
  base = `http://127.0.0.1:${PORT}/`;
  copyFileSync(SCRIPT, join(dir, 'play-server.ps1'));
  mkdirSync(join(dir, 'game'));
  writeFileSync(join(dir, 'game', 'index.html'), '<!doctype html><title>t</title>');
  await start();
}, START_TIMEOUT_MS + 5_000);
afterAll(async () => {
  await stop();
  rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(!PWSH)('play-server.ps1: the second copy of a save', () => {
  it('has no copy at first: 404 with the JSON answer, and makes no folder yet', async () => {
    const r = await get(1);
    expect(r.status).toBe(404);
    expect(r.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await r.text()).toBe('{"error":"none"}');
    expect(existsSync(join(data, 'home'))).toBe(false);
  });

  it('PUT keeps a copy, GET gives back exactly the bytes sent (UTF-8, no BOM, no re-serialising)', async () => {
    const body = ` ${save({ day: 4, word: 'café ✓', n: 1.0 })}\n`;
    const r0 = await put(1, body);
    expect(r0.status).toBe(200);
    expect(await r0.text()).toBe('{"ok":true}');
    const r = await get(1);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(body, 'utf8'))).toBe(true);
    expect(slotText(1)).toBe(body);
    // no temporary file is left behind
    expect(readdirSync(join(data, 'home')).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('refuses what is not a save, a bad slot and a body over 1 MB, and keeps the old copy', async () => {
    const before = slotText(1);
    for (const bad of [
      'not json',
      '[1,2]',
      '[{"v":1}]',
      '',
      '{}',
      JSON.stringify({ hero: 'ellie' }),
      '{"v":"3"}',
      '{"v":true}',
      '{"V":3}',
      '\u{feff}{"v":3}',
    ]) {
      const r = await put(1, bad);
      expect(r.status, `body ${JSON.stringify(bad)}`).toBe(400);
      expect(await r.text()).toBe('{"error":"not a save"}');
    }
    expect((await put(4, save())).status).toBe(404);
    expect((await put(0, save())).status).toBe(404);
    expect((await put('x', save())).status).toBe(404);
    const big = save({ pad: 'x'.repeat(1024 * 1024) });
    expect((await put(1, big)).status).toBe(413);
    // just under the limit goes in
    const ok = save({ pad: 'x'.repeat(1024 * 1024 - 100) });
    expect((await put(3, ok)).status).toBe(200);
    expect(slotText(3)).toBe(ok);
    expect(slotText(1)).toBe(before);
  });

  it('keeps at most one history file per slot in 10 minutes', async () => {
    expect(histFiles(1)).toHaveLength(1);
    const first = readFileSync(join(hist, histFiles(1)[0]!), 'utf8');
    for (let i = 0; i < 5; i++) expect((await put(1, save({ day: 5 + i }))).status).toBe(200);
    expect(histFiles(1)).toHaveLength(1);
    // the history file is the first save of the window: nothing newer overwrote it
    expect(readFileSync(join(hist, histFiles(1)[0]!), 'utf8')).toBe(first);
    expect(JSON.parse(await (await get(1)).text()).day).toBe(9);
  });

  it('thins the history to the newest 40 per slot, and leaves other slots alone', async () => {
    const stampOf = (i: number) => `2026010${1 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}0000Z`;
    for (let i = 0; i < 45; i++) writeFileSync(join(hist, `slot2-${stampOf(i)}.json`), save({ old: i }));
    writeFileSync(join(hist, 'slot3-20260101T000000Z.json'), save());
    expect((await put(2, save({ day: 1 }))).status).toBe(200);
    const files = histFiles(2).sort();
    expect(files).toHaveLength(40);
    expect(files).not.toContain(`slot2-${stampOf(0)}.json`);
    expect(files).not.toContain(`slot2-${stampOf(5)}.json`);
    expect(files).toContain(`slot2-${stampOf(6)}.json`);
    expect(files.at(-1)).toMatch(/^slot2-\d{8}T\d{6}Z\.json$/);
    expect(readFileSync(join(hist, files.at(-1)!), 'utf8')).toBe(save({ day: 1 }));
    expect(existsSync(join(hist, 'slot3-20260101T000000Z.json'))).toBe(true);
  });

  it('DELETE moves the copy into history: nothing is destroyed, and it does not come back', async () => {
    const text = slotText(1);
    const r = await del(1);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('{"ok":true}');
    const gone = await get(1);
    expect(gone.status).toBe(404);
    expect(JSON.parse(readFileSync(slotFile(1), 'utf8')).text).toBeNull();
    const moved = histFiles(1).filter((f) => f.includes('deleted'));
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatch(/^slot1-\d{8}T\d{6}Z-deleted\.json$/);
    expect(readFileSync(join(hist, moved[0]!), 'utf8')).toBe(text);
    const again = await del(1);
    expect(again.status).toBe(404);
    expect(await again.text()).toBe('{"error":"none"}');
    // a later save is a new copy again
    expect((await put(1, save({ day: 20 }))).status).toBe(200);
    expect((await get(1)).status).toBe(200);
  });

  it('adopts a legacy file and fences a delayed write after deletion and restart', async () => {
    const legacy = `\uFEFF${save({ old: 'café' })}`;
    const file = join(data, 'home', 'slot2.json');
    rmSync(slotFile(2), { force: true });
    rmSync(hist, { recursive: true, force: true });
    writeFileSync(file, legacy);
    const old = await get(2);
    const revision = `"legacy-${createHash('sha256').update(legacy).digest('hex')}"`;
    expect(old.headers.get('etag')).toBe(revision);
    expect(Buffer.from(await old.arrayBuffer())).toEqual(Buffer.from(legacy));
    expect((await fetch(`${base}api/home/save/2`, { method: 'PUT', body: save() })).status).toBe(428);
    const removed = await fetch(`${base}api/home/save/2`, { method: 'DELETE', headers: { 'If-Match': revision } });
    expect(removed.status).toBe(200);
    const tombstone = removed.headers.get('etag');
    expect(readFileSync(file, 'utf8')).toBe(legacy);
    expect(readFileSync(join(hist, histFiles(2).find((name) => name.includes('-deleted'))!), 'utf8')).toBe(legacy);
    await stop();
    await start();
    const gone = await get(2);
    expect(gone.status).toBe(404);
    expect(gone.headers.get('etag')).toBe(tombstone);
    expect(
      (
        await fetch(`${base}api/home/save/2`, {
          method: 'PUT',
          headers: { 'If-Match': revision },
          body: save({ day: 2 }),
        })
      ).status,
    ).toBe(412);
    expect((await get(2)).status).toBe(404);
  });

  it('reports an unreadable directory in place of a slot', async () => {
    rmSync(slotFile(2), { force: true });
    mkdirSync(slotFile(2));
    try {
      expect((await get(2)).status).toBe(500);
    } finally {
      rmSync(slotFile(2), { recursive: true });
    }
  });

  it('moves a damaged state aside and offers the newest good history file, never the legacy file', async () => {
    const legacy = save({ day: 90 });
    writeFileSync(join(data, 'home', 'slot2.json'), legacy);
    for (const name of histFiles(2)) rmSync(join(hist, name));
    writeFileSync(join(hist, 'slot2-20260101T000000Z.json'), save({ day: 1 }));
    writeFileSync(join(hist, 'slot2-20260102T000000Z-deleted.json'), save({ day: 2 }));
    // the last thing known of the slot is that it was deleted: it is empty, twice
    writeFileSync(slotFile(2), 'bad state');
    for (let i = 0; i < 2; i++) {
      const gone = await get(2);
      expect(gone.status).toBe(404);
      expect(gone.headers.get('etag')).toBe('"empty"');
    }
    writeFileSync(join(hist, 'slot2-20260103T000000Z.json'), save({ day: 3 }));
    writeFileSync(join(hist, 'slot2-20260104T000000Z.json'), '{half');
    writeFileSync(slotFile(2), JSON.stringify({ revision: 'a'.repeat(32), text: 'broken' }));
    const back = await get(2);
    expect(back.status).toBe(200);
    expect(await back.text()).toBe(save({ day: 3 }));
    const revision = back.headers.get('etag')!;
    expect(revision).toMatch(/^"[a-f0-9]{32}"$/);
    expect(revision).not.toBe(`"${'a'.repeat(32)}"`);
    expect((await get(2)).headers.get('etag')).toBe(revision);
    expect((await put(2, save({ day: 4 }))).status).toBe(200);
    expect(await (await get(2)).text()).toBe(save({ day: 4 }));
    const kept = readdirSync(join(data, 'home')).filter((f) => f.startsWith('slot2.state.damaged-'));
    expect(kept).toHaveLength(2);
    expect(kept.map((f) => readFileSync(join(data, 'home', f), 'utf8'))).toContain('bad state');
    expect(readFileSync(join(data, 'home', 'slot2.json'), 'utf8')).toBe(legacy);
  });

  it('still keeps history after the clock was set back, one copy in ten minutes', async () => {
    const ahead = new Date('2090-01-01T00:00:00Z');
    const file = join(hist, 'slot2-20900101T000000Z.json');
    writeFileSync(file, save({ day: 1 }));
    utimesSync(file, ahead, ahead);
    for (const day of [5, 6, 7]) expect((await put(2, save({ day }))).status).toBe(200);
    const after = histFiles(2).filter((f) => f > 'slot2-20900101T000000Z.json');
    expect(after).toEqual(['slot2-20900101T000001Z.json']);
    expect(readFileSync(join(hist, after[0]!), 'utf8')).toBe(save({ day: 5 }));
  });

  it('does not hide a new game behind a deletion that was dated in the future', async () => {
    for (const name of histFiles(2)) rmSync(join(hist, name));
    writeFileSync(join(hist, 'slot2-20900201T000000Z-deleted.json'), save({ day: 1 }));
    expect((await put(2, save({ day: 8 }))).status).toBe(200);
    expect(histFiles(2)).toContain('slot2-20900201T000001Z.json');
    writeFileSync(slotFile(2), 'bad state');
    expect(await (await get(2)).text()).toBe(save({ day: 8 }));
  });

  it('removes the temporary file of a failed write', () => {
    // The shipped function, taken out of the script, with a stream that fails half way as on a full disk.
    const target = join(dir, 'failed-write.json');
    const run = spawnSync(
      PWSH!,
      [
        '-NoProfile',
        '-Command',
        `
        $ErrorActionPreference = 'Stop'
        $ast = [System.Management.Automation.Language.Parser]::ParseFile($env:WS_SCRIPT, [ref]$null, [ref]$null)
        $isIt = { $args[0] -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $args[0].Name -eq 'Write-Atomic' }
        $found = $ast.FindAll($isIt, $true) | Select-Object -First 1
        . ([scriptblock]::Create($found.Extent.Text))
        function New-Object {
          [System.IO.File]::WriteAllText($args[1][0], 'half')
          $stream = [pscustomobject]@{}
          $stream | Add-Member -MemberType ScriptMethod -Name Write -Value { throw 'disk full' }
          $stream | Add-Member -MemberType ScriptMethod -Name Dispose -Value { }
          return $stream
        }
        try { Write-Atomic $env:WS_TARGET ([byte[]]@(1, 2, 3)); 'written' } catch { "failed: $_" }
        `,
      ],
      { env: { ...process.env, WS_SCRIPT: SCRIPT, WS_TARGET: target }, encoding: 'utf8' },
    );
    expect(run.stdout).toContain('disk full');
    expect(readdirSync(dir).filter((f) => f.startsWith('failed-write'))).toEqual([]);
  }, 30_000);

  it('removes old temporary files at a start and nothing else', async () => {
    await stop();
    const old = [`slot1.state.json.${'a'.repeat(32)}.tmp`, `history/slot1-20260101T000000Z.json.${'b'.repeat(32)}.tmp`];
    for (const name of old) writeFileSync(join(data, 'home', name), 'half');
    writeFileSync(join(data, 'home', 'notes.tmp'), 'mine');
    await start();
    for (const name of old) expect(existsSync(join(data, 'home', name))).toBe(false);
    expect(existsSync(join(data, 'home', 'notes.tmp'))).toBe(true);
    rmSync(join(data, 'home', 'notes.tmp'));
    expect((await get(2)).status).toBe(200);
  }, 60_000);

  it('keeps the game that a new one replaces as it was at the end, and the new one at once', async () => {
    expect((await del(2)).status).toBe(200);
    for (const name of histFiles(2)) rmSync(join(hist, name));
    const games = [
      save({ day: 5, ticks: 9000 }),
      save({ day: 6, ticks: 9900 }),
      save({ day: 1, ticks: 10 }),
      save({ day: 1, ticks: 20 }),
    ];
    for (const game of games) expect((await put(2, game)).status).toBe(200);
    const texts = histFiles(2)
      .sort()
      .map((f) => readFileSync(join(hist, f), 'utf8'));
    expect(texts).toEqual(games.slice(0, 3));
    // under a name of its own, so that a long day with the new game does not push it out
    const replaced = histFiles(2).filter((f) => f.endsWith('-replaced.json'));
    expect(replaced.map((f) => readFileSync(join(hist, f), 'utf8'))).toEqual([games[1]]);
  });

  it('keeps the last copy of each of 14 days beside the newest 40', async () => {
    for (const name of histFiles(2)) rmSync(join(hist, name));
    const two = (i: number) => String(i).padStart(2, '0');
    const add = (at: string) => writeFileSync(join(hist, `slot2-${at}Z.json`), save({ at }));
    for (let d = 1; d <= 20; d++) for (const hour of ['08', '20']) add(`202601${two(d)}T${hour}0000`);
    for (let m = 0; m < 45; m++) add(`20260201T10${two(m)}00`);
    expect((await put(2, save({ day: 2 }))).status).toBe(200);
    const files = histFiles(2).sort();
    // today and 1 February are two of the 14 days, and all of the newest 40
    expect(files.filter((f) => f.startsWith('slot2-202601'))).toEqual(
      Array.from({ length: 12 }, (_, i) => `slot2-202601${two(9 + i)}T200000Z.json`),
    );
    expect(files).toHaveLength(12 + 40);
    expect(files).not.toContain('slot2-20260201T100500Z.json');
    expect(files).toContain('slot2-20260201T100600Z.json');
  });

  it('only GET, PUT and DELETE; other /api/home/ paths are 404; the game files are still served', async () => {
    const post = await fetch(`${base}api/home/save/1`, { method: 'POST', body: save() });
    expect(post.status).toBe(405);
    expect(post.headers.get('content-type')).toContain('json');
    expect((await fetch(`${base}api/home/other`)).status).toBe(404);
    expect((await fetch(`${base}api/home/save/4`)).status).toBe(404);
    expect((await fetch(base)).status).toBe(200);
    expect((await fetch(`${base}index.html`, { method: 'POST', body: 'x' })).status).toBe(405);
  });

  it('rejects a stale writer after a newer save', async () => {
    const initial = await get(3);
    const revision = initial.headers.get('etag') ?? '"empty"';
    const a = save({ day: 1 });
    const b = save({ day: 2 });
    const first = await fetch(`${base}api/home/save/3`, { method: 'PUT', headers: { 'If-Match': revision }, body: a });
    expect(first.status).toBe(200);
    const nextRevision = first.headers.get('etag') ?? revision;
    const second = await fetch(`${base}api/home/save/3`, {
      method: 'PUT',
      headers: { 'If-Match': nextRevision },
      body: b,
    });
    expect(second.status).toBe(200);
    const stale = await fetch(`${base}api/home/save/3`, {
      method: 'PUT',
      headers: { 'If-Match': nextRevision },
      body: a,
    });
    expect(stale.status).toBe(412);
    expect(await (await get(3)).text()).toBe(b);
  });

  it('answers many saves at once without losing the newest', async () => {
    const revision = (await get(3)).headers.get('etag')!;
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        fetch(`${base}api/home/save/3`, { method: 'PUT', headers: { 'If-Match': revision }, body: save({ n: i }) }),
      ),
    );
    expect(rs.map((r) => r.status).filter((status) => status === 200)).toHaveLength(1);
    expect(rs.map((r) => r.status).filter((status) => status === 412)).toHaveLength(11);
    expect(typeof JSON.parse(await (await get(3)).text()).n).toBe('number');
    expect(readdirSync(join(data, 'home')).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('still saves when history cannot be written, but does not delete', async () => {
    const revision = (await get(3)).headers.get('etag')!;
    rmSync(hist, { recursive: true, force: true });
    writeFileSync(hist, 'blocked');
    const url = `${base}api/home/save/3`;
    const body = save({ day: 999 });
    const saved = await fetch(url, { method: 'PUT', headers: { 'If-Match': revision }, body });
    expect(saved.status).toBe(200);
    const now = saved.headers.get('etag')!;
    expect((await fetch(url, { method: 'DELETE', headers: { 'If-Match': now } })).status).toBe(500);
    const after = await get(3);
    expect(after.headers.get('etag')).toBe(now);
    expect(await after.text()).toBe(body);
  });
});

describe.skipIf(!PWSH)('play-server.ps1: one address', () => {
  const ask = (host: string, path: string, method = 'GET') =>
    new Promise<{ status: number; location: string | undefined }>((ok, fail) => {
      const r = request({ host: '127.0.0.1', port: PORT, path, method, headers: { Host: host } }, (res) => {
        res.resume();
        ok({ status: res.statusCode ?? 0, location: res.headers.location });
      });
      r.on('error', fail);
      r.end();
    });

  it('sends localhost on to 127.0.0.1 on the same port, path and query', async () => {
    expect(await ask(`localhost:${PORT}`, '/')).toEqual({ status: 302, location: `http://127.0.0.1:${PORT}/` });
    expect(await ask(`LocalHost:${PORT}`, '/a/b.html?x=1')).toEqual({
      status: 302,
      location: `http://127.0.0.1:${PORT}/a/b.html?x=1`,
    });
    expect((await ask(`localhost:${PORT}`, '/api/home/save/1')).status).toBe(302);
    expect((await ask(`localhost:${PORT}`, '/api/home/save/1', 'PUT')).status).toBe(302);
    // no port in Host: the port the server listens on
    expect((await ask('localhost', '/x')).location).toBe(`http://127.0.0.1:${PORT}/x`);
  });
  it('leaves 127.0.0.1 alone', async () => {
    expect((await ask(`127.0.0.1:${PORT}`, '/')).status).toBe(200);
  });
  it('refuses every other name, so a web page pointed at this computer cannot reach the saves', async () => {
    for (const host of [`game.example:${PORT}`, `127.0.0.1.example:${PORT}`, '127.0.0.1:1', '127.0.0.1'])
      for (const path of ['/', '/personal.json', '/api/players', '/api/home/save/1'])
        expect((await ask(host, path)).status, `${host} ${path}`).toBe(403);
    expect((await ask(`game.example:${PORT}`, '/api/home/save/1', 'DELETE')).status).toBe(403);
  });
});
