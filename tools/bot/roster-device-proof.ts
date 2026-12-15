// Synthetic phone and tablet accessibility checks against an isolated hosted build.
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { startPlayers } from './players-server.ts';
import { launch, sleep, tap, waitFor } from './lib.ts';
const arg = (n: string, d: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : d);
const port = Number(arg('--port', '47717'));
const url = `http://127.0.0.1:${port}/`;
const server = await startPlayers(resolve(arg('--dist', 'dist')), port);
try {
  const phone = await launch('chromium', { touch: 'iPhone 13' });
  try {
    await phone.page.goto(url);
    await phone.page.waitForSelector('#touch-card');
    assert(await phone.page.locator('#touch-card').isVisible());
    assert.match((await phone.page.locator('#touch-card').textContent()) ?? '', /bigger screen/i);
    assert.equal(await phone.page.locator('canvas').count(), 0);
    console.log('phone: readable refusal, no game');
  } finally {
    await phone.close();
  }
  const tablet = await launch(process.argv.includes('--headed') ? 'chrome' : 'chromium', {
    touch: 'iPad Pro 11 landscape',
  });
  try {
    await tablet.ctx.grantPermissions([]);
    await tablet.page.emulateMedia({ reducedMotion: 'reduce' });
    await tablet.page.goto(url);
    await waitFor(
      tablet.page,
      () => (window as any).__game?.game.scene.getScene('Title')?.mode === 'who',
      'roster',
      30000,
    );
    assert(await tablet.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
    assert.equal(await tablet.page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode), 'who');
    const vp = tablet.page.viewportSize()!;
    await tablet.page.setViewportSize({ width: vp.height, height: vp.width });
    await waitFor(tablet.page, () => !!document.querySelector('#touch-card.on'), 'turn prompt', 10000);
    assert(await tablet.page.locator('#touch-card').isVisible());
    assert.match((await tablet.page.locator('#touch-card').textContent()) ?? '', /turn/i);
    await tablet.page.setViewportSize(vp);
    await waitFor(tablet.page, () => !document.querySelector('#touch-card.on'), 'landscape return', 10000);
    assert.equal(await tablet.page.evaluate(() => (window as any).__game.game.scene.getScene('Title').mode), 'who');
    console.log('tablet: reduced-motion preference active; rotation prompt and roster return');
    await tablet.page.locator('canvas').first().focus();
    await tap(tablet.page, 'ArrowDown');
    if (process.argv.includes('--headed')) {
      // Only a real background tab can establish that the browser went
      // hidden and the sound stayed suspended after transient callbacks.
      await tablet.page.waitForFunction(() => (window as any).__game.game.sound.context.state === 'running');
      await tablet.page.evaluate(() => {
        (window as any).__hidden = false;
        document.addEventListener('visibilitychange', (event) => {
          if (event.isTrusted && document.hidden) (window as any).__hidden = true;
        });
      });
      const session = await tablet.ctx.newCDPSession(tablet.page);
      await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
      const other = await tablet.ctx.newPage();
      await other.bringToFront();
      await sleep(700);
      const state = await tablet.page.evaluate(() => [
        (window as any).__hidden,
        document.hidden,
        (window as any).__game.game.sound.context.state,
      ]);
      assert.deepEqual(state, [true, true, 'suspended']);
      await other.close();
      await tablet.page.bringToFront();
      await session.detach();
      await tablet.page.waitForFunction(
        () => !document.hidden && (window as any).__game.game.sound.context.state === 'running',
        undefined,
        { timeout: 5000 },
      );
      console.log('Trusted tab change suspended audio and restored it on return');
    }
  } finally {
    await tablet.close();
  }
} finally {
  await server.stop();
}
