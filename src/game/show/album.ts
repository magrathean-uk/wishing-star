import { setList } from '../../core/concert.ts';

// Only local builds explicitly packaged with music receive the album tag.
// A shared save has no ability to enable a concert or request an audio URL.
export function trackFiles(content: string): string[] {
  const hashes = content.trim().split(' ');
  if (hashes.length !== setList.length || !hashes.every((t) => /^[a-f0-9]{12}$/.test(t))) return [];
  return setList.map(({ id }, i) => 'assets/' + id + '-' + hashes[i] + '.mp3');
}
export function album() {
  if (typeof document === 'undefined' || !/^https?:$/.test(location.protocol)) return [];
  return trackFiles(document.querySelector<HTMLMetaElement>('meta[name="star-concert"]')?.content ?? '');
}
export function hasSet() {
  return album().length === setList.length;
}
