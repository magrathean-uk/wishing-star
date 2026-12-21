import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface ImmutableAsset {
  bytes: number;
  sha256: string;
}

export type ImmutableManifest = Record<string, ImmutableAsset>;
type Bundle = Record<string, { type: 'chunk'; code: string } | { type: 'asset'; source: string | Uint8Array }>;

const bundleName = /^assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|png|webp|avif|svg|mp3)$/;
const artName = /^([a-f0-9]{64})\.(?:webp|avif|png|jpg|jpeg|ktx)$/;

function digest(data: string | Uint8Array): ImmutableAsset {
  const bytes = typeof data === 'string' ? Buffer.from(data) : data;
  return { bytes: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * Only hashed Vite output and artwork named by its full SHA-256 can enter the worker's allowlist.
 * Future art exporters write public/assets/immutable/<sha256>.<image extension>.
 */
export function immutableManifest(
  bundle: Bundle,
  publicDir: string,
  readEmitted?: (path: string) => Uint8Array,
): ImmutableManifest {
  const manifest: ImmutableManifest = {};
  for (const [name, entry] of Object.entries(bundle)) {
    if (!bundleName.test(name)) continue;
    manifest[name] = digest(readEmitted ? readEmitted(name) : entry.type === 'chunk' ? entry.code : entry.source);
  }
  const artDir = join(publicDir, 'assets', 'immutable');
  if (existsSync(artDir)) {
    for (const file of readdirSync(artDir, { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const match = artName.exec(file.name);
      if (!match) continue;
      const info = digest(readFileSync(join(artDir, file.name)));
      if (info.sha256 !== match[1]) throw new Error(`Immutable artwork digest mismatch: ${file.name}`);
      manifest[`assets/immutable/${file.name}`] = info;
    }
  }
  return Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
}
