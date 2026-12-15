// Synthetic phone and tablet accessibility checks against an isolated hosted build.
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { startPlayers } from './players-server.ts';
import { launch, sleep, waitFor } from './lib.ts';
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
  const tablet = await launch('chromium', {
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
    const executable = arg('--audio-browser', '');
    if (executable) await checkAudio(executable);
  } finally {
    await tablet.close();
  }
} finally {
  await server.stop();
}

// Playwright normally forces focus even on a background tab. Use a fresh
// Chrome profile with native tab visibility for the actual audio check.
async function checkAudio(executable: string) {
  const profile = mkdtempSync(join(tmpdir(), 'ws-audio-'));
  const chrome = spawn(
    resolve(executable),
    [
      '--headless',
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      '--disable-background-networking',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const closed = once(chrome, 'close').catch(() => undefined);
  try {
    const file = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !existsSync(file) && chrome.pid; i++) await sleep(100);
    const port = Number(readFileSync(file, 'utf8').split('\n')[0]);
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { noDefaults: true });
    try {
      const ctx = browser.contexts()[0]!;
      const page = ctx.pages()[0] ?? (await ctx.newPage());
      await page.goto(url);
      await page.waitForFunction(() => (window as any).__game?.game.scene.getScene('Title')?.mode === 'who');
      await page.keyboard.press('ArrowDown');
      const running = () =>
        page.waitForFunction(
          () => !document.hidden && (window as any).__game.game.sound.context.state === 'running',
          undefined,
          { timeout: 5000 },
        );
      await running();
      await page.evaluate(() =>
        document.addEventListener('visibilitychange', (e) => {
          if (e.isTrusted && document.hidden) (window as any).__hidden = true;
        }),
      );
      const tab = await ctx.newPage();
      await tab.bringToFront();
      await sleep(700);
      assert.deepEqual(
        await page.evaluate(() => [
          (window as any).__hidden,
          document.hidden,
          (window as any).__game.game.sound.context.state,
        ]),
        [true, true, 'suspended'],
      );
      await tab.close();
      await page.bringToFront();
      await running();
      console.log('Native Chrome tab change suspended audio and restored it on return');
    } finally {
      await browser.close();
    }
  } finally {
    if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGTERM');
    await closed;
    rmSync(profile, { recursive: true, force: true });
  }
}
