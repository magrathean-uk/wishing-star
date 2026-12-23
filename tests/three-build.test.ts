import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { build, resolveConfig, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../vite.config.ts';

// Use a disposable island and letter. No test needs to read an existing build
// or the text that a family has placed beside it.
describe('3D preview outputs', () => {
  let root: string;
  const file = (name: string) => resolve(root, name);
  const put = (name: string, body: string) => {
    mkdirSync(dirname(file(name)), { recursive: true });
    writeFileSync(file(name), body);
  };
  const settings = (mode: string): InlineConfig => ({
    configFile: false,
    root,
    mode,
    plugins: config.plugins,
    logLevel: 'silent',
  });

  beforeEach(() => {
    vi.stubEnv('VITE_REQUIRE_PLAYERS', '');
    root = mkdtempSync(resolve(tmpdir(), 'wishing-star-preview-'));
    put('index.html', '<!doctype html><title>Test</title><p>Island</p>');
    put('src/data/personal.json', '{"letter":"example"}');
    put('dist/personal.json', '{"letter":"keep this"}');
    put('public/assets/atlas/index.json', '{"items":["items-1"]}');
    for (const path of [
      'icons/icon.png',
      'manifest.webmanifest',
      'assets/brand/logo.png',
      'assets/atlas/items-1.json',
      'assets/atlas/items-1.webp',
      'assets/atlas/rooms.webp',
      'assets/icons/faces/example.png',
      'assets/icons/tool.png',
      'unrelated.txt',
    ])
      put('public/' + path, 'fixture');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('keeps a plain three build separate and emits only the shared art', async () => {
    await build(settings('three'));
    expect(readFileSync(file('dist/personal.json'), 'utf8')).toBe('{"letter":"keep this"}');
    for (const asset of ['index.html', 'icons/icon.png', 'manifest.webmanifest', 'assets/brand/logo.png']) {
      expect(existsSync(file('dist-3d/' + asset)), asset).toBe(true);
    }
    for (const excluded of [
      'personal.json',
      'sw.js',
      'assets/icons/tool.png',
      'assets/atlas/index.json',
      'assets/atlas/items-1.webp',
      'assets/atlas/items-1.json',
      'assets/atlas/rooms.webp',
      'assets/icons/faces/example.png',
      'unrelated.txt',
    ]) {
      expect(existsSync(file('dist-3d/' + excluded)), excluded).toBe(false);
    }
  });

  it('respects an explicit preview destination and keeps the local worker off', async () => {
    vi.stubEnv('VITE_REQUIRE_PLAYERS', '1');
    const args = { ...settings('three'), build: { outDir: 'other' } };
    const buildConfig = await resolveConfig(args, 'build');
    expect(buildConfig.plugins.map((p) => p.name)).not.toContain('hosted-asset-worker');
    await build(args);
    expect(existsSync(file('other/index.html'))).toBe(true);
    expect(existsSync(file('other/personal.json'))).toBe(false);
    expect(existsSync(file('other/sw.js'))).toBe(false);
    expect(existsSync(file('dist-3d'))).toBe(false);
  });

  it('copies the letter only with a classic output bundle', async () => {
    const serve = await resolveConfig(settings('development'), 'serve');
    const files = serve.plugins.find((p) => p.name === 'personal-file');
    expect(files?.configureServer).toBeDefined();
    expect(files?.closeBundle).toBeUndefined();
    const test = await resolveConfig(settings('test'), 'serve');
    expect(test.plugins.map((p) => p.name)).not.toContain('personal-file');
    const args = { ...settings('production'), build: { outDir: 'classic' } };
    await build({ ...args, build: { ...args.build, write: false } });
    expect(existsSync(file('classic/personal.json'))).toBe(false);
    await build(args);
    expect(readFileSync(file('classic/personal.json'), 'utf8')).toBe('{"letter":"example"}');
    expect(readFileSync(file('dist/personal.json'), 'utf8')).toBe('{"letter":"keep this"}');
  });

  it('uses the local letter in a home build and never in a guest build', async () => {
    put('src/data/personal.local.json', '{"letter":"local"}');
    await build({ ...settings('production'), build: { outDir: 'home' } });
    expect(readFileSync(file('home/personal.json'), 'utf8')).toBe('{"letter":"local"}');
    await build({ ...settings('guest'), build: { outDir: 'play' } });
    expect(existsSync(file('play/personal.json'))).toBe(false);
  });
});
