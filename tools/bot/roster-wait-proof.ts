// Cancel a delayed synthetic sign-in and retry an offline sign-in on the hosted path.
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { startPlayers } from './players-server.ts';
import { itIsMe, launch, sleep, tap, waitFor } from './lib.ts';
const arg = (n: string, d: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : d);
const port = Number(arg('--port', '47715'));
const server = await startPlayers(resolve(arg('--dist', 'dist')), port);
const b = await launch('chromium', { width: 1920, height: 1080 });
const mode = (m: string) =>
  waitFor(
    b.page,
    new Function(`return window.__game?.game.scene.getScene('Title').mode === ${JSON.stringify(m)}`) as () => boolean,
    m,
    30000,
  );
const password = async () => {
  for (const ch of server.pw.p1!) await tap(b.page, ch, 60, 120);
  await tap(b.page, 'Enter');
};
try {
  let release!: () => void;
  const gate = new Promise<void>((done) => {
    release = done;
  });
  let gotReply!: () => void;
  const reply = new Promise<void>((done) => {
    gotReply = done;
  });
  await b.ctx.route('**/api/login', async (route) => {
    const response = await route.fetch();
    gotReply();
    await gate;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await b.page.goto(`http://127.0.0.1:${port}/`);
  await mode('who');
  await b.page.locator('canvas').first().focus();
  await tap(b.page, 'ArrowDown');
  await tap(b.page, 'Space');
  await waitFor(b.page, () => (window as any).__game.game.scene.getScene('Title').picker?.step === 'pass', 'password');
  await password();
  await reply;
  await mode('busy');
  await tap(b.page, 'Escape');
  await mode('who');
  release();
  await sleep(1500);
  assert.equal(await b.page.evaluate(() => localStorage.getItem('ws_token')), null);
  assert.equal(await b.page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode), 'who');
  console.log('cancelled wait ignored late successful login');
  await b.ctx.unroute('**/api/login');
  await b.ctx.route('**/api/login', (route) => route.fulfill({ status: 503, body: 'offline' }));
  // Cancel returns to the roster, retaining the selected entry.
  await tap(b.page, 'Space');
  await password();
  await mode('who');
  assert.equal(await b.page.evaluate(() => localStorage.getItem('ws_token')), null);
  await b.ctx.unroute('**/api/login');
  await password();
  await mode('menu');
  assert(await b.page.evaluate(() => !!localStorage.getItem('ws_token')));
  console.log('offline sign-in retry succeeded');
  assert.equal(
    await b.page.evaluate(() =>
      fetch('api/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('ws_token')}` },
      }).then((r) => r.status),
    ),
    200,
  );
  await b.page.reload();
  await itIsMe(b.page);
  await mode('who');
  await waitFor(
    b.page,
    () => (window as any).__game.game.scene.getScene('Title').picker?.step === 'pass',
    'expired login prompt',
  );
  await b.page.locator('canvas').first().focus();
  await password();
  await mode('menu');
  console.log('expired login prompted for password and recovered');
} finally {
  await b.close();
  await server.stop();
}
