// Compile just the studio entry in memory. The browser has no game profile
// or server. Even the material maps are embedded in this temporary bundle.
import assert from 'node:assert/strict';
import { chromium, type Page } from '@playwright/test';
import { build } from 'vite';

export async function studio<T>(entry: string, expose: (page: Page) => Promise<T>): Promise<T> {
  const built = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { lib: { entry, name: 'Lens', formats: ['iife'] }, write: false, target: 'es2022' },
  });
  const bundle = Array.isArray(built) ? built[0] : built;
  assert.ok(bundle && 'output' in bundle && bundle.output[0]?.type === 'chunk');
  const browser = await chromium.launch({ channel: process.env.THREE_BROWSER, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage(),
      errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addScriptTag({ content: bundle.output[0].code });
    const result = await expose(page);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await browser.close();
  }
}
