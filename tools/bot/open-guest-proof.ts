// The guest without a password, in the browser: signs in with one press, meets the main player in the meadow, and
// starts afresh after the daily clearing although this browser still holds yesterday's game.
// npm run build with VITE_REQUIRE_PLAYERS=1 VITE_GUEST_LINK=1 to dist/roster first, then: node tools/bot/open-guest-proof.ts
import { readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { strict as assert } from 'node:assert';
import type { Page } from '@playwright/test';
import { startPlayers } from './players-server.ts';
import { itIsMe, launch, pressesToWalk, sleep, startNewGame, tap, waitFor } from './lib.ts';

const arg = (n: string, d: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : d);
const port = Number(arg('--port', '47721'));
const url = `http://127.0.0.1:${port}/`;
const shots = arg('--shots', '');
const { work, pw, stop, restart } = await startPlayers(resolve(arg('--dist', 'dist/roster')), port);
const playersFile = join(work, 'data/players.json');
writeFileSync(playersFile, JSON.stringify({ ...JSON.parse(readFileSync(playersFile, 'utf8')), guest: { open: true } }));

const titleOf = (page: Page) =>
  page.evaluate(() => {
    const t = (window as any).__game.game.scene.getScene('Title');
    return {
      sel: t.picker?.sel,
      step: t.picker?.step,
      rows: (t.picker?.rows ?? []).map((r: any) => r.text as string),
      items: t.items as string[],
    };
  });
async function mode(page: Page, expected: string) {
  await page.bringToFront();
  await waitFor(page, () => String((window as any).__game?.scene ?? '').includes('Title'), 'title scene', 30000);
  await waitFor(
    page,
    new Function(
      `return window.__game?.game.scene.getScene('Title').mode === ${JSON.stringify(expected)}`,
    ) as () => boolean,
    expected,
    30000,
  );
  await page.locator('canvas').first().focus();
  await sleep(500);
}
async function choose(page: Page, item: string) {
  await mode(page, 'menu');
  for (let i = 0; i < 6; i++) {
    const at = await page.evaluate(() => {
      const t = (window as any).__game.game.scene.getScene('Title');
      return t.items[t.sel];
    });
    if (at === item) break;
    await tap(page, 'ArrowDown');
    await sleep(250);
  }
  await tap(page, 'Space');
}
/** From the list, one press on the last row. */
async function enterAsGuest(page: Page) {
  await mode(page, 'who');
  const list = await titleOf(page);
  assert.equal(list.rows.length, 12, 'the guest takes the place of the link to the separate game');
  assert(list.rows.at(-1)!.endsWith('Play as a guest'));
  if (list.sel !== 11) await tap(page, 'ArrowUp');
  assert.equal((await titleOf(page)).sel, 11);
  await tap(page, 'Space');
  await mode(page, 'menu');
}
const others = (page: Page) =>
  page.evaluate(() => [...((window as any).__game.game.scene.getScene('Meet').others as Map<string, unknown>).keys()]);

try {
  await restart();
  const guest = await launch('chromium', { width: 1920, height: 1080 });
  await guest.page.goto(url);
  await enterAsGuest(guest.page);
  assert.deepEqual((await titleOf(guest.page)).items, ['Play', 'Play together', 'Options', 'Change player']);
  await startNewGame(guest.page, 'koala');
  await waitFor(guest.page, () => (window as any).__game.g.s.quests.prologue?.step >= 1, 'opening', 30000);
  await pressesToWalk(guest.page);
  await waitFor(guest.page, () => !!localStorage.getItem('ws_pl_guest'), 'a guest save', 60000);
  const saves = join(work, 'data/saves');
  for (let i = 0; i < 60 && !readdirSync(saves).includes('guest.json'); i++) await sleep(500);
  assert(readdirSync(saves).includes('guest.json'));
  await guest.page.reload();
  await itIsMe(guest.page);
  await mode(guest.page, 'menu');
  assert.equal((await titleOf(guest.page)).items[0], 'Continue');

  const her = await launch('chromium', { width: 1920, height: 1080 });
  await her.page.goto(url);
  await mode(her.page, 'who');
  await tap(her.page, 'Space');
  await waitFor(
    her.page,
    () => (window as any).__game.game.scene.getScene('Title').picker?.step === 'pass',
    'her password',
  );
  for (const ch of pw.hero!) await tap(her.page, ch, 40, 60);
  await tap(her.page, 'Enter');
  await mode(her.page, 'menu');
  await startNewGame(her.page, 'ellie');
  await waitFor(her.page, () => (window as any).__game.g.s.quests.prologue?.step >= 1, 'her opening', 30000);
  await pressesToWalk(her.page);
  await waitFor(her.page, () => !!localStorage.getItem('ws_pl_hero'), 'her save', 60000);
  await sleep(6000);
  await her.page.reload();
  await itIsMe(her.page);

  await choose(her.page, 'Play together');
  await choose(guest.page, 'Play together');
  const inMeadow = () => String((window as any).__game?.scene ?? '').includes('Meet');
  await waitFor(her.page, inMeadow, 'her meadow', 40000);
  await waitFor(guest.page, inMeadow, 'the guest in the meadow', 40000);
  await sleep(3000);
  assert.deepEqual(await others(her.page), ['guest']);
  assert.deepEqual(await others(guest.page), ['hero']);
  if (shots) {
    await her.page.bringToFront();
    await sleep(1000);
    await her.page.screenshot({ path: join(shots, 'her-meadow.png') });
    await guest.page.bringToFront();
    await sleep(1000);
    await guest.page.screenshot({ path: join(shots, 'guest-meadow.png') });
  }

  // The next day: the server clears the guest and ends the login. This browser still holds the game.
  const heroBefore = readFileSync(join(saves, 'hero.json'), 'utf8');
  await her.close();
  const old = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  for (const f of readdirSync(saves)) utimesSync(join(saves, f), old, old);
  const sessionsFile = join(work, 'data/sessions.json');
  await guest.page.goto('about:blank');
  const sessions = JSON.parse(readFileSync(sessionsFile, 'utf8'));
  for (const s of Object.values(sessions) as { id: string; exp: number }[]) if (s.id === 'guest') s.exp = 1;
  // written while the server is down, or its own copy would come back
  await restart(() => writeFileSync(sessionsFile, JSON.stringify(sessions)));
  assert.deepEqual(
    readdirSync(saves).filter((f) => f.startsWith('guest.')),
    [],
  );
  assert.equal(readFileSync(join(saves, 'hero.json'), 'utf8'), heroBefore);
  await guest.page.goto(url);
  assert(await guest.page.evaluate(() => !!localStorage.getItem('ws_pl_guest')));
  await itIsMe(guest.page);
  await enterAsGuest(guest.page);
  assert.equal((await titleOf(guest.page)).items[0], 'Play', 'yesterday must not come back');
  assert.equal(await guest.page.evaluate(() => localStorage.getItem('ws_pl_guest')), null);
  await sleep(6000);
  assert.deepEqual(
    readdirSync(saves).filter((f) => f.startsWith('guest.')),
    [],
  );

  // Anyone can send the guest's save, also one that no game can open: the next guest still gets in and can play.
  writeFileSync(join(saves, 'guest.json'), JSON.stringify({ n: 7, dev: 'x', base: 0, save: { v: 99 } }));
  await guest.page.reload();
  await itIsMe(guest.page);
  await mode(guest.page, 'menu');
  assert.equal((await titleOf(guest.page)).items[0], 'Play');
  await startNewGame(guest.page, 'koala');
  await waitFor(guest.page, () => (window as any).__game.g.s.quests.prologue?.step >= 1, 'a new opening', 30000);
  await pressesToWalk(guest.page);
  const isGame = () => {
    try {
      return JSON.parse(readFileSync(join(saves, 'guest.json'), 'utf8')).save.v !== 99;
    } catch {
      return false;
    }
  };
  for (let i = 0; i < 120 && !isGame(); i++) await sleep(500);
  assert(isGame());
  await guest.close();
  console.log('OPEN GUEST OK: one press, own save, the meadow with the main player, a fresh start after the clearing');
} finally {
  await stop();
}
