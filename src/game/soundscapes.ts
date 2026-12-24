import { decode } from './decodeAudio.ts';

// Vite includes hashed URLs in the offline manifest. Fetch only the current place.
const files = import.meta.glob<string>('./soundscapes/*.mp3', { eager: true, query: '?url', import: 'default' });

export function soundscapeUrl(id: string): string | undefined {
  const base = id.replace(/_night$/, '');
  const name = id === 'meadow_night' || id === 'forest_night' ? 'night' : base === 'hall' ? 'mine' : base;
  return files[`./soundscapes/${name}.mp3`];
}

export async function loadSoundscape(ctx: BaseAudioContext, id: string): Promise<AudioBuffer> {
  const url = soundscapeUrl(id);
  if (!url) throw new Error('Missing soundscape');
  const response = await fetch(url);
  if (!response.ok) throw new Error('Soundscape unavailable');
  return decode(ctx, await response.arrayBuffer());
}

// Blend the opening into the last second in place. The loop wraps to the sample
// after the blended opening. Leave decoder padding outside the loop on WebKit.
export function joinLoop(buffer: AudioBuffer): [number, number] {
  const rate = buffer.sampleRate;
  const pad = Math.round(rate * 0.1);
  const end = buffer.length - pad;
  const n = Math.min(rate, Math.floor((end - pad) / 2));
  if (n < 2) throw new Error('Short soundscape');
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      data[end - n + i] = data[end - n + i]! * Math.sqrt(1 - t) + data[pad + i]! * Math.sqrt(t);
    }
  }
  return [(pad + n) / rate, end / rate];
}
