import { afterEach, expect, it, vi } from 'vitest';
import { changeTicks, type ConcertClock, setList, songLength } from '../src/core/concert.ts';
import { BandAudio } from '../src/game/show/bandAudio.ts';

afterEach(() => vi.restoreAllMocks());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('asks for a song again after a failed download, waits longer each time, and then plays it', async () => {
  let now = 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const start = vi.fn();
  const node = { connect: (next: object) => next, disconnect() {} };
  const context = {
    currentTime: 5,
    state: 'running',
    createBufferSource: () => ({ ...node, start, stop() {} }),
    createGain: () => ({ ...node, gain: { setTargetAtTime() {}, cancelScheduledValues() {} } }),
  };
  let online = false;
  const download = vi.fn(async () => {
    if (!online) throw new Error('offline');
    return new ArrayBuffer(8);
  });
  const decode = async () => ({ duration: setList[0]!.end }) as AudioBuffer;
  const band = new BandAudio(context as unknown as BaseAudioContext, {} as AudioNode, { download, decode });
  const clock: ConcertClock = { song: 0, ticks: 0 };
  const play = async () => {
    for (let i = 0; i < 5; i++) {
      band.sync(clock);
      await settle();
    }
  };
  await play();
  expect(download).toHaveBeenCalledTimes(1);
  now += 5000;
  await play();
  expect(download).toHaveBeenCalledTimes(2);
  now += 5000;
  await play();
  expect(download).toHaveBeenCalledTimes(2);
  now += 5000;
  online = true;
  await play();
  expect(download).toHaveBeenCalledTimes(3);
  expect(start).toHaveBeenCalledTimes(1);
  band.dispose();
});

it('moves the show up to the song after a slow frame, and never plays a beat twice', async () => {
  const start = vi.fn();
  const node = { connect: (next: object) => next, disconnect() {} };
  const context = {
    currentTime: 5,
    state: 'running',
    createBufferSource: () => ({ ...node, start, stop() {} }),
    createGain: () => ({ ...node, gain: { setTargetAtTime() {}, cancelScheduledValues() {} } }),
  };
  const decode = async () => ({ duration: setList[0]!.end }) as AudioBuffer;
  const band = new BandAudio(context as unknown as BaseAudioContext, {} as AudioNode, {
    download: async () => new ArrayBuffer(8),
    decode,
  });
  const clock: ConcertClock = { song: 0, ticks: 60 };
  band.sync(clock);
  await settle();
  band.sync(clock);
  expect(start).toHaveBeenCalledTimes(1);
  // the sound ran on for a second while the dancers got no step
  context.currentTime += 1;
  expect(band.sync(clock)).toBe(true);
  expect(clock.ticks).toBe(120);
  expect(start).toHaveBeenCalledTimes(1);
  // near the end the last tick is left, so the song change still happens
  const end = Math.round(songLength(setList[0]!) * 60);
  clock.ticks = end - 30;
  context.currentTime += (end - 30 - 120) / 60;
  band.sync(clock);
  context.currentTime += 1;
  band.sync(clock);
  expect(clock.ticks).toBe(end - 1);
  expect(start).toHaveBeenCalledTimes(1);
  band.dispose();
});

it('holds one decoded song at a time and downloads each song once, however often the show repeats', async () => {
  const node = { connect: (next: object) => next, disconnect() {} };
  const context = {
    currentTime: 5,
    state: 'running',
    createBufferSource: () => ({ ...node, start() {}, stop() {} }),
    createGain: () => ({ ...node, gain: { setTargetAtTime() {}, cancelScheduledValues() {} } }),
  };
  const download = vi.fn(async (_song: number) => new ArrayBuffer(8));
  const sizes: number[] = [];
  const decode = vi.fn(async (_ctx: BaseAudioContext, song: number, data: ArrayBuffer) => {
    sizes.push(data.byteLength);
    // as the browser does: the bytes are gone afterwards
    structuredClone(data, { transfer: [data] });
    return { duration: setList[song]!.end } as AudioBuffer;
  });
  const band = new BandAudio(context as unknown as BaseAudioContext, {} as AudioNode, { download, decode });
  const songs = setList.length;
  for (let i = 0; i < songs * 3; i++) {
    const song = i % songs;
    // the bands change places, the song plays, and its last seconds come
    for (const at of [
      { ticks: 0, countIn: changeTicks },
      { ticks: 60 },
      { ticks: (songLength(setList[song]!) - 3) * 60 },
    ]) {
      context.currentTime += 1000;
      const clock = { song, ...at } as ConcertClock;
      band.sync(clock);
      await settle();
      expect(band.sync(clock)).toBe(true);
      expect(decode).toHaveBeenCalledTimes(i + 1);
    }
    expect(download).toHaveBeenCalledTimes(Math.min(i + 2, songs));
  }
  expect(sizes.every((n) => n === 8)).toBe(true);
  band.dispose();
});
