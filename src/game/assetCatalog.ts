/** The area catalogue is metadata only. It does not retain or load any texture. */
export interface AreaCatalog {
  version: 1;
  directory: string;
  persistent: { items: string[]; ui: string[] };
  opening: string[];
  dynamicOwner: string;
  pages: Record<string, { owners: string[]; bytes: number; sha256: string }>;
  owners: Record<string, string[]>;
  frames: Record<string, { page: string; sourcePage: string; sourceFrame: string }>;
}

/** Return null for missing or inconsistent manifests so the original atlas stays usable. */
export function readAreaCatalog(value: unknown): AreaCatalog | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Partial<AreaCatalog>;
  const list = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const safe = (name: string) => /^[a-zA-Z0-9_-]+$/.test(name);
  if (
    data.version !== 1 ||
    data.directory !== 'atlas/area' ||
    !data.persistent ||
    !list(data.persistent.items) ||
    !list(data.persistent.ui) ||
    !list(data.opening) ||
    typeof data.dynamicOwner !== 'string' ||
    !record(data.pages) ||
    !record(data.owners) ||
    !record(data.frames)
  )
    return null;
  for (const [page, entry] of Object.entries(data.pages)) {
    if (!safe(page) || !entry || !list(entry.owners) || !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0)
      return null;
  }
  for (const pages of Object.values(data.owners)) if (!list(pages) || pages.some((p) => !data.pages![p])) return null;
  for (const frame of Object.values(data.frames))
    if (
      !frame ||
      !data.pages[frame.page] ||
      typeof frame.sourcePage !== 'string' ||
      typeof frame.sourceFrame !== 'string'
    )
      return null;
  return data as AreaCatalog;
}

export function areaPages(catalog: AreaCatalog, owners: readonly string[]): string[] {
  return [...new Set(owners.flatMap((owner) => catalog.owners[owner] ?? []))];
}

/** URLs are asset-relative and must stay local. Entries may only replace the matching WebP with an AVIF. */
export type AssetVariants = Record<string, string>;
export function readAssetVariants(value: unknown): AssetVariants {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries = (value as { variants?: unknown }).variants;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return {};
  const safe = (v: string) => /^[a-zA-Z0-9_/@.-]+$/.test(v) && !v.split('/').includes('..') && !v.startsWith('/');
  return Object.fromEntries(
    Object.entries(entries).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' &&
        entry[0].endsWith('.webp') &&
        entry[1].endsWith('.avif') &&
        safe(entry[0]) &&
        safe(entry[1]),
    ),
  );
}
