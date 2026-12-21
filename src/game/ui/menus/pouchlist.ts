// Small pouches fit on a single page. Keep the newest first as keys and tools arrive.
export function pouchShown(ids: string[], fit = 15, page = 0): { shown: string[]; more: number } {
  const newest = ids.slice().reverse();
  const size = ids.length <= fit ? fit : fit - 1;
  const start = page * size;
  return { shown: newest.slice(start, start + size), more: Math.max(0, ids.length - start - size) };
}
