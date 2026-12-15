// Synthetic end-to-end service-worker test. No personal data, deployed assets or external network are used.
// Run at low priority: node tools/bot/hosted-cache.ts --out /path/to/receipt.json
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { chromium, type BrowserContext, type Page } from '@playwright/test';

const outArg = process.argv.indexOf('--out');
const out = outArg >= 0 ? process.argv[outArg + 1] : undefined;
if (!out) throw new Error('Supply --out for the receipt');
const template = readFileSync(resolve(import.meta.dirname, '../release/asset-sw.js'), 'utf8');
type Entry = { bytes: number; sha256: string };
type Revision = { manifest: Record<string, Entry>; assets: Record<string, string> };
const manifestEntry = (text: string): Entry => ({
  bytes: Buffer.byteLength(text),
  sha256: createHash('sha256').update(text).digest('hex'),
});
const makeRevision = (version: 'a' | 'b'): Revision => {
  const assets: Record<string, string> = {
    [`assets/app-${version.repeat(8)}.js`]: `// version ${version}\n`,
    [`assets/lazy-${version.repeat(8)}.js`]: `// lazy ${version}\n`,
    [`assets/missed-${version.repeat(8)}.js`]: `// missed ${version}\n`,
  };
  if (version === 'b')
    for (let i = 0; i < 34; i++) assets[`assets/item-${String(i).padStart(8, '0')}.js`] = `// item ${i}\n`;
  return { assets, manifest: Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, manifestEntry(v)])) };
};
const a = makeRevision('a');
const b = makeRevision('b');
let revision: 'a' | 'b' | 'quota' = 'a';
let retainPrevious = true;
const counts = new Map<string, number>();
const requestBytes = new Map<string, number>();
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const key = url.pathname + url.search;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  res.setHeader('Cache-Control', 'no-store');
  if (url.pathname === '/game/sw.js') {
    const current = revision === 'a' ? a : b;
    const quota =
      revision === 'quota'
        ? "Object.defineProperty(caches,'open',{value:async()=>{throw new DOMException('full','QuotaExceededError')}});\n"
        : '';
    const script =
      quota + template.replace('__ASSET_MANIFEST__', JSON.stringify(current.manifest)) + `\n// ${revision}\n`;
    res.setHeader('Content-Type', 'text/javascript');
    res.end(script);
    return;
  }
  if (url.pathname === '/game/' || url.pathname === '/offline/') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><title>TEST: cache integration</title><p>Test run</p>');
    return;
  }
  const path = url.pathname.startsWith('/game/') ? url.pathname.slice('/game/'.length) : '';
  const current = revision === 'a' ? a : b;
  const body = current.assets[path] ?? (retainPrevious ? (a.assets[path] ?? b.assets[path]) : undefined);
  if (body !== undefined) {
    requestBytes.set(path, (requestBytes.get(path) ?? 0) + Buffer.byteLength(body));
    res.setHeader('Content-Type', 'text/javascript');
    res.end(body);
    return;
  }
  if (['/game/api/test', '/game/personal.json', '/game/assets/mutable.json'].includes(url.pathname)) {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ count: counts.get(key) }));
    return;
  }
  res.statusCode = 404;
  res.end('missing');
});
await new Promise<void>((done) => server.listen(5349, '127.0.0.1', done));
const base = 'http://127.0.0.1:5349';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const results: Record<string, unknown> = {};
const contexts: BrowserContext[] = [];
const check = (value: unknown, message: string) => assert.ok(value, message);
async function freshPage(context: BrowserContext, path = '/game/'): Promise<Page> {
  const page = await context.newPage();
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.goto(base + path);
  check((await page.title()).startsWith('TEST'), 'test page labelled');
  return page;
}
async function fetchText(page: Page, path: string, authorization = false) {
  return page.evaluate(
    async ([p, auth]) => {
      const response = await fetch(p, auth ? { headers: { Authorization: 'Bearer synthetic' } } : {});
      return { status: response.status, text: await response.text() };
    },
    [path, authorization] as const,
  );
}
async function cacheContains(page: Page, path: string) {
  await page.waitForFunction(
    async (name) => {
      const cache = await caches.open('wishing-star-immutable-v1');
      return !!(await cache.match(name));
    },
    path,
    { timeout: 10000 },
  );
}
try {
  const context = await browser.newContext();
  contexts.push(context);
  const old = await freshPage(context);
  await old.evaluate(async () => {
    await navigator.serviceWorker.register('/game/sw.js', { scope: '/game/' });
    await navigator.serviceWorker.ready;
  });
  await old.reload();
  await old.waitForFunction(() => !!navigator.serviceWorker.controller);
  const scope = await old.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  assert.equal(scope, `${base}/game/`);
  const appA = '/game/assets/app-aaaaaaaa.js';
  const lazyA = '/game/assets/lazy-aaaaaaaa.js';
  assert.equal((await fetchText(old, appA)).text, a.assets[appA.slice(6)]);
  await cacheContains(old, appA);
  const before = counts.get(appA) ?? 0;
  const firstBytes = requestBytes.get(appA.slice(6)) ?? 0;
  assert.equal((await fetchText(old, appA)).text, a.assets[appA.slice(6)]);
  assert.equal(counts.get(appA), before);
  results.warm = { firstNetworkBytes: firstBytes, repeatNetworkBytes: 0, repeatServerRequests: 0 };

  const excluded = ['/game/personal.json', '/game/api/test', '/game/assets/mutable.json', appA + '?v=1'];
  for (const path of excluded) {
    const oldCount = counts.get(path) ?? 0;
    await fetchText(old, path);
    await fetchText(old, path);
    assert.equal((counts.get(path) ?? 0) - oldCount, 2, `excluded ${path}`);
  }
  const authCount = counts.get(appA) ?? 0;
  await fetchText(old, appA, true);
  assert.equal((counts.get(appA) ?? 0) - authCount, 1);
  results.exclusions = { personal: true, api: true, mutable: true, query: true, authorization: true };

  revision = 'b';
  await old.evaluate(async () => (await navigator.serviceWorker.getRegistration('/game/'))!.update());
  await old.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration('/game/'))?.waiting, null, {
    timeout: 15000,
  });
  const oldLazy = await fetchText(old, lazyA);
  assert.equal(oldLazy.status, 200);
  assert.equal(oldLazy.text, a.assets[lazyA.slice(6)]);
  results.oldTab = { oldLazyAvailableWithRetainedReleaseAssets: true, newWorkerWaits: true };
  // An old tab still needs uncached old files to remain available on the origin.
  const oldUncached = '/game/assets/missed-aaaaaaaa.js';
  retainPrevious = false;
  assert.equal((await fetchText(old, oldUncached)).status, 404);
  retainPrevious = true;
  assert.equal((await fetchText(old, oldUncached)).status, 200);
  results.oldTabNeedsPreviousFiles = true;
  await old.close();
  const current = await freshPage(context);
  await current.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.equal((await fetchText(current, '/game/assets/app-bbbbbbbb.js')).text, b.assets['assets/app-bbbbbbbb.js']);
  await cacheContains(current, '/game/assets/app-bbbbbbbb.js');
  for (let i = 0; i < 34; i++) await fetchText(current, `/game/assets/item-${String(i).padStart(8, '0')}.js`);
  await current.waitForFunction(
    async () => (await (await caches.open('wishing-star-immutable-v1')).keys()).length === 32,
    null,
    { timeout: 15000 },
  );
  results.bound = { maximumEntries: 32 };

  revision = 'a';
  await current.evaluate(async () => (await navigator.serviceWorker.getRegistration('/game/'))!.update());
  await current.waitForFunction(
    async () => !!(await navigator.serviceWorker.getRegistration('/game/'))?.waiting,
    null,
    {
      timeout: 15000,
    },
  );
  await current.close();
  const rolledBack = await freshPage(context);
  await rolledBack.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.equal((await fetchText(rolledBack, appA)).text, a.assets[appA.slice(6)]);
  await cacheContains(rolledBack, appA);
  const rollbackCount = counts.get(appA) ?? 0;
  await fetchText(rolledBack, appA);
  assert.equal(counts.get(appA), rollbackCount);
  results.rollback = { oldRevisionActiveAfterClientsClose: true };

  const offlineContext = await browser.newContext();
  contexts.push(offlineContext);
  const offline = await freshPage(offlineContext, '/offline/');
  assert.equal(await offline.evaluate(() => !!navigator.serviceWorker.controller), false);
  assert.equal(await offline.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  results.offlineGift = { controlled: false, registrations: 0 };

  revision = 'quota';
  const quotaContext = await browser.newContext();
  contexts.push(quotaContext);
  const quotaPage = await freshPage(quotaContext);
  await quotaPage.evaluate(async () => {
    await navigator.serviceWorker.register('/game/sw.js', { scope: '/game/' });
    await navigator.serviceWorker.ready;
  });
  await quotaPage.reload();
  await quotaPage.waitForFunction(() => !!navigator.serviceWorker.controller);
  const quotaAsset = '/game/assets/app-bbbbbbbb.js';
  const countBefore = counts.get(quotaAsset) ?? 0;
  assert.equal((await fetchText(quotaPage, quotaAsset)).status, 200);
  assert.equal((await fetchText(quotaPage, quotaAsset)).status, 200);
  assert.equal((counts.get(quotaAsset) ?? 0) - countBefore, 2);
  results.quota = { simulatedCacheOpenFailure: true, networkFallbackRequests: 2 };
  writeFileSync(out, JSON.stringify({ result: 'PASS', browser: browser.version(), scope, ...results }, null, 2) + '\n');
  console.log('HOSTED CACHE SYNTHETIC PASS');
} catch (error) {
  writeFileSync(
    out,
    JSON.stringify({ result: 'FAIL', browser: browser.version(), ...results, error: String(error) }, null, 2) + '\n',
  );
  throw error;
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
  await new Promise<void>((done) => server.close(() => done()));
}
