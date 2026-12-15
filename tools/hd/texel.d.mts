export interface TexelRow {
  group: string;
  kind: string;
  key: string;
  frame: string;
  native: string;
  drawn: string;
  perUnit: number;
  space: string;
  r1080: number;
  r1440: number;
  r2160: number;
  r2160close: number;
  /** r1080 of the denser picture the 1440 and 2160 buffers draw instead (the outdoor ground's dense set) */
  r1080hd?: number;
  /** r1080 of the sprite texture the game draws on buffers of sprLines or more */
  r1080spr?: number;
  sprLines?: number;
  /** The 4K path has been qualified and must continue to reach a passing mark. */
  require4kPass?: boolean;
  count: number;
  file: string;
  code: string;
  note: string;
  static: string;
}
export function texelRows(
  root: string,
): Promise<{ rows: TexelRow[]; zoom: number; close: number; lines: Record<string, string> }>;
export function cottagePaths(read: (file: string) => string): {
  rows: { name: string; size: number; code: string }[];
  window: string;
};
