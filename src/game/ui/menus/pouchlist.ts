// Which pouch things the Bag lists: the newest first, and how many older ones the last row only counts.

/** Past `fit` things the last row says "and N more", so one fewer thing is listed. Ids come in the order she got them. */
export function pouchShown(ids: string[], fit = 15): { shown: string[]; more: number } {
  const newest = ids.slice().reverse();
  const shown = newest.length > fit ? newest.slice(0, fit - 1) : newest;
  return { shown, more: newest.length - shown.length };
}
