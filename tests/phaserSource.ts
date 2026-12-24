import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

/** One of Phaser's own classes, which run without a browser. Its package names only the finished builds as entries. */
export function phaserSource(file: string): any {
  return require(join(dirname(require.resolve('phaser/package.json')), 'src', file));
}
