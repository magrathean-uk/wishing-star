// Hosted cold starts with a disposable roster and injected unavailable, invalid and slow replies.
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { startPlayers } from './players-server.ts';
import { launch, sleep, tap, waitFor } from './lib.ts';
const arg = (n: string, d: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : d);
const port = Number(arg('--port', '47714'));
const url = `http://127.0.0.1:${port}/`;
const server = await startPlayers(resolve(arg('--dist', 'dist')), port);
try {
  for (const kind of ['missing', 'invalid', 'slow'] as const) {
    const b = await launch('chromium', { width: 1920, height: 1080 });
    try {
      await b.ctx.route('**/api/players', async (route) => {
        if (kind === 'slow') await sleep(6500);
        await route
          .fulfill(
            kind === 'missing'
              ? { status: 503, body: 'unavailable' }
              : {
                  status: 200,
                  contentType: 'application/json',
                  body: kind === 'invalid' ? '{"players":[]}' : '{"players":[{"id":"p1","label":"Player 1"}]}',
                },
          )
          .catch(() => undefined);
      });
      await b.page.goto(url);
      await waitFor(
        b.page,
        () => (window as any).__game?.game.scene.getScene('Title')?.mode === 'nogame',
        `${kind} retry`,
        30000,
      );
      const info = await b.page.evaluate(() => {
        const t = (window as any).__game.game.scene.getScene('Title');
        return {
          items: t.items,
          texts: t.children.list.filter((x: any) => x.type === 'Text' && x.visible).map((x: any) => x.text),
          keys: Object.keys(localStorage),
        };
      });
      assert(!info.items.includes('Play'));
      assert(!info.keys.some((x: string) => x.startsWith('ws_pl_') || /^ws_save/.test(x)));
      assert(
        info.texts.some((x: string) => /retry|try again/i.test(x)),
        `${kind}: retry prompt`,
      );
      if (kind === 'slow') {
        await sleep(2500);
        assert.equal(await b.page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode), 'nogame');
      }
      await b.ctx.unroute('**/api/players');
      await b.page.locator('canvas').first().focus();
      await tap(b.page, 'Space');
      await waitFor(
        b.page,
        () => (window as any).__game?.game.scene.getScene('Title')?.mode === 'who',
        `${kind} successful retry`,
        30000,
      );
      console.log(`${kind}: no game opened; retry restored roster`);
    } finally {
      await b.close();
    }
  }
  console.log('ROSTER FAULT OK');
} finally {
  await server.stop();
}
