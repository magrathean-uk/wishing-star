export type FieldKind = 'petal' | 'leaf' | 'seed' | 'chaff' | 'firefly' | 'sea';

export interface FieldStyle {
  kind: FieldKind;
  count: number;
  tint: number;
  butterflies?: number;
}

const petals: FieldStyle = { kind: 'petal', count: 8, tint: 0xffe4e9, butterflies: 2 };
const square: FieldStyle = { kind: 'leaf', count: 4, tint: 0xb3d683 };
const forest: FieldStyle = { kind: 'leaf', count: 8, tint: 0x9fcf81 };
const hills: FieldStyle = { kind: 'seed', count: 6, tint: 0xf6edc8 };
const plains: FieldStyle = { kind: 'chaff', count: 8, tint: 0xe4d898 };
const sea: FieldStyle = { kind: 'sea', count: 10, tint: 0xffffff };
const moonSea: FieldStyle = { kind: 'sea', count: 5, tint: 0xc9e7ff };
const fireflies: FieldStyle = { kind: 'firefly', count: 12, tint: 0xe1eda0 };
const forestFireflies: FieldStyle = { kind: 'firefly', count: 16, tint: 0xe1eda0 };
const hillFireflies: FieldStyle = { kind: 'firefly', count: 10, tint: 0xe1eda0 };
const squareFireflies: FieldStyle = { kind: 'firefly', count: 8, tint: 0xe1eda0 };

const day: Record<string, FieldStyle> = {
  H: petals,
  B: petals,
  W: square,
  G: forest,
  F: forest,
  U: hills,
  P: hills,
  V: hills,
  S: sea,
  T: sea,
  L: plains,
};
const night: Record<string, FieldStyle> = {
  H: fireflies,
  B: fireflies,
  W: squareFireflies,
  G: forestFireflies,
  F: forestFireflies,
  U: hillFireflies,
  P: hillFireflies,
  V: hillFireflies,
  S: moonSea,
  T: moonSea,
  L: fireflies,
};

/** Sky level is the existing outdoor darkness, from zero by day to about 0.66 at night. */
export function fieldStyle(region: string, darkness: number, xmas: boolean): FieldStyle | undefined {
  if (xmas) return undefined;
  return (darkness >= 0.2 ? night : day)[region];
}
