import { describe, expect, it, vi } from 'vitest';
import { type Mesh, Vector3 } from 'three';
import {
  changeTicks,
  concertLevel,
  entrance,
  openConcert,
  playConcert,
  setList,
  songLength,
  toggleSpeaker,
  type ConcertClock,
} from '../src/core/concert.ts';
import { trackFiles } from '../src/game/show/album.ts';
import { BandAudio } from '../src/game/show/bandAudio.ts';
import { spectrum, meterSong, clearMeter } from '../src/game/show/spectrum.ts';
import { createActor, createSinger, trimCastCache } from '../src/game/three/cast.ts';
import { atInstrument, Note } from '../src/game/three/show/instruments.ts';
import { Dancer, beatAt } from '../src/game/three/show/dance.ts';
import { liveActors } from '../src/game/three/cast/kit.ts';

describe('Christmas concert', () => {
  it('welcomes once, plays the full cues and loops back to Golden without skipping a tick', () => {
    const c = openConcert();
    const play = (n: number) => {
      for (let i = 0; i < n; i++) playConcert(c, false, false, false);
    };
    play(entrance.play * 60 - 1);
    expect(c.entrance).toBe(entrance.play * 60 - 1);
    expect(c.ticks).toBe(0);
    play(1);
    for (let loop = 0; loop < 2; loop++)
      for (const [i, song] of setList.entries()) {
        expect(c.entrance).toBeUndefined();
        expect(c.ticks).toBe(0);
        expect(c.song).toBe(i);
        const ticks = Math.round(60 * songLength(song));
        play(ticks - 1);
        expect(c.ticks).toBe(ticks - 1);
        play(1);
        expect(c.from).toBe(i);
        expect(c.fromTicks).toBe(ticks);
        expect(c.song).toBe((i + 1) % 3);
        expect(c.countIn).toBe(changeTicks);
        play(changeTicks);
      }
    expect(c.song).toBe(0);
    expect(playConcert(c, false, true, false)).toBe(false);
  });
  it('keeps the beat of a manual skip while the singers cross the stage', () => {
    const c = openConcert();
    c.entrance = undefined;
    c.ticks = 4239;
    playConcert(c, false, false, true);
    expect(c.fromTicks).toBe(4240);
    expect(c.song).toBe(2);
    expect(c.ticks).toBe(0);
    const singer = createSinger('rumi');
    const actor = new Dancer(singer);
    const hand = singer.root.getObjectByName('handR')!;
    const prior = new Vector3(),
      position = new Vector3();
    const beat = beatAt(setList[0], 4240 / 60);
    try {
      actor.perform(setList[0], beat, 0, false);
      hand.getWorldPosition(prior);
      for (let i = 0; i <= changeTicks; i++) {
        actor.swap(0, 1, i / changeTicks, false);
        if (i < 20) actor.blendShow(setList[0], beat, 0, false, 1 - i / 20);
        if (i > changeTicks - 20) actor.blendShow(setList[2], 0, 1, false, 1 - (changeTicks - i) / 20);
        hand.getWorldPosition(position);
        expect(position.distanceTo(prior)).toBeLessThan(0.19);
        prior.copy(position);
        actor.sole(0, position);
        expect(position.y).toBeGreaterThan(0.0095);
        if (i < changeTicks) playConcert(c, false, false, false);
      }
      expect(c.elapsed).toBe(changeTicks + 1);
      expect(c.ticks).toBe(0);
      actor.perform(setList[2], 0, 1, false);
      expect(hand.getWorldPosition(position).distanceTo(prior)).toBeLessThan(0.002);
    } finally {
      singer.dispose();
      trimCastCache();
    }
  });
  it('respects a mute, makes a one-show exception only on request and yields to Options', () => {
    const clock = openConcert();
    expect(concertLevel(clock, 0)).toBe(0);
    toggleSpeaker(clock, 0);
    expect(concertLevel(clock, 0)).toBeGreaterThan(0);
    expect(concertLevel(undefined, 0)).toBe(0);
    expect(concertLevel(clock, 0.16)).toBe(0.16);
    toggleSpeaker(clock, 0.16);
    expect(concertLevel(clock, 0.16)).toBe(0);
    toggleSpeaker(clock, 0.16);
    expect(concertLevel(clock, 0.16)).toBe(0.16);
    expect(concertLevel(clock, 0)).toBe(0);
  });
  it('allows only three known local audio paths for a matching album tag', () => {
    const hashes = ['01abcdefabcd', '0b2352456789', 'cccccccccccc'];
    expect(trackFiles(hashes.join(' '))).toEqual(setList.map((s, i) => 'assets/' + s.id + '-' + hashes[i] + '.mp3'));
    for (const t of [
      '',
      '../outside',
      'hello.mp3',
      'https://example.org',
      '01abcdefabcd',
      '../123456789 ' + hashes.slice(1).join(' '),
    ])
      expect(trackFiles(t)).toEqual([]);
  });
  it('loads only the next song, plays from the correct beat, and releases late decodes', async () => {
    const calls: {
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];
    const settled = () => new Promise((done) => setTimeout(done, 0));
    const signals: AbortSignal[] = [];
    const data = { duration: 200 } as AudioBuffer;
    const context = {
      currentTime: 5,
      state: 'running',
      createBufferSource() {
        const player = { connect: (node: object) => node, start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
        calls.push(player);
        return player;
      },
      createGain: () => ({
        gain: { setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
      }),
    };
    let resolve!: (data: AudioBuffer) => void;
    const promise = new Promise<AudioBuffer>((done) => {
      resolve = done;
    });
    const download = vi.fn(async (_song: number, signal: AbortSignal) => {
      signals.push(signal);
      return new ArrayBuffer(8);
    });
    const decode = vi.fn(async (_ctx: BaseAudioContext, i: number) => (i === 1 ? promise : data));
    const audio = new BandAudio(context as unknown as BaseAudioContext, {} as AudioNode, { download, decode });
    const c: ConcertClock = { song: 0, ticks: 0 };
    audio.prepare(0);
    audio.prepare(0);
    await settled();
    expect(audio.sync(c)).toBe(true);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(calls[0]!.start).toHaveBeenCalledWith(5, setList[0].start, songLength(setList[0]));
    context.currentTime += 2;
    c.ticks = 120;
    audio.sync(c);
    expect(calls).toHaveLength(1);
    audio.pause();
    audio.pause();
    expect(calls[0]!.stop).toHaveBeenCalledTimes(1);
    context.currentTime += 3;
    audio.sync(c);
    expect(calls[1]!.start).toHaveBeenCalledWith(10, setList[0].start + 2, songLength(setList[0]) - 2);
    c.ticks = Math.floor((songLength(setList[0]) - 4) * 60);
    context.currentTime = 8 + c.ticks / 60;
    audio.sync(c);
    await settled();
    // (the next song is downloaded and waits: two decoded songs at once are too much for an iPad)
    expect(download).toHaveBeenCalledTimes(2);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
    c.countIn = changeTicks;
    c.ticks = 0;
    c.song = 1;
    expect(audio.sync(c)).toBe(true);
    await settled();
    expect(decode).toHaveBeenCalledTimes(2);
    expect(signals[0]!.aborted).toBe(true);
    expect(calls[1]!.stop).toHaveBeenCalledTimes(1);
    c.countIn = 0;
    expect(audio.sync(c)).toBe(false);
    audio.dispose();
    resolve(data);
    await settled();
    expect(calls).toHaveLength(2);
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
  it('samples the song for the lights without routing it to a second output', () => {
    const clock = openConcert();
    const context = { currentTime: 0, createAnalyser: () => node };
    const node = {
      context: context as { currentTime: number },
      frequencyBinCount: 256,
      getByteFrequencyData: vi.fn((data: Uint8Array) => {
        data[5] = 122;
      }),
      connect: vi.fn(),
    };
    const fader = { context, connect: vi.fn() };
    meterSong(clock, fader as unknown as GainNode);
    expect(fader.connect).toHaveBeenCalledWith(node);
    expect(node.connect).not.toHaveBeenCalled();
    const data = spectrum(clock);
    expect(data?.[5]).toBe(122);
    expect(spectrum(openConcert())).toBeUndefined();
    context.currentTime += 0.016;
    expect(spectrum(clock)).toBe(data);
    expect(node.getByteFrequencyData).toHaveBeenCalledTimes(1);
    context.currentTime += 0.024;
    expect(spectrum(clock)).toBe(data);
    expect(node.getByteFrequencyData).toHaveBeenCalledTimes(2);
    clearMeter(clock);
    expect(spectrum(clock)).toBeUndefined();
    // The rest of the concert works if the browser refuses a tap or a read.
    meterSong(clock, {} as GainNode);
    expect(spectrum(clock)).toBeUndefined();
    meterSong(clock, fader as unknown as GainNode);
    node.getByteFrequencyData.mockImplementationOnce(() => {
      throw Error('Read failed');
    });
    expect(spectrum(clock)).toBeUndefined();
    expect(spectrum(clock)).toBeUndefined();
  });
  it('takes each backing singer to the keys and pads on the beat without hiding the lead', () => {
    const point = new Vector3(),
      note = new Note();
    for (const [i, { lead }] of setList.entries()) {
      const actor = createSinger(lead),
        dancer = new Dancer(actor);
      try {
        for (const [k, song] of setList.entries()) {
          const side = ((i + 4 - k) % 3) - 1;
          expect(atInstrument(song, 12, side)).toBe(Number(side !== 0));
          if (!side) continue;
          for (let b = 12; b < 20; b += 0.5) {
            const left = Number.isInteger(b);
            dancer.perform(song, b, side, false);
            note.set(side, left ? 1 : -1, b, false);
            const arm = actor.root.getObjectByName(left ? 'fArmL' : 'fArmR') as Mesh;
            arm.updateWorldMatrix(true, false);
            const p = arm.geometry.getAttribute('position');
            let separation = Infinity;
            for (let j = 0; j < p.count; j++) {
              point.fromBufferAttribute(p, j).applyMatrix4(arm.matrixWorld);
              if (Math.abs(point.x - note.light.x) < 0.031 && Math.abs(point.z - note.light.z) < 0.04)
                separation = Math.min(separation, point.y - note.light.y);
            }
            expect(separation).toBeGreaterThan(-0.002);
            expect(separation).toBeLessThan(0.014);
          }
        }
      } finally {
        actor.dispose();
        trimCastCache();
      }
    }
  });
  it('gives each stage costume a separate rig with working feet and a distinct silhouette', () => {
    const n = liveActors();
    const heights: number[] = [];
    for (const [i, { lead }] of setList.entries()) {
      const street = createActor(lead, 'biped', false);
      const a = createSinger(lead);
      const actor = new Dancer(a);
      const head = a.root.getObjectByName('head')!;
      const foot = a.root.getObjectByName('ankleL')!;
      const w = new Vector3();
      heights.push(head.getWorldPosition(w).y);
      expect(head.children[0]).not.toBe(street.root.getObjectByName('head')!.children[0]);
      expect(a.root.getObjectByName('plait2') !== undefined).toBe(lead === 'rumi');
      expect(a.root.getObjectByName('tailL0') !== undefined).toBe(lead === 'mira');
      for (let f = 0; f <= entrance.play * 60; f += 4) {
        actor.greet(i, f / 60, 0, false);
        if (!Number.isFinite(foot.getWorldPosition(w).y) || w.y < 0.064) throw Error(lead + ' lost footing at ' + f);
      }
      for (const [j, song] of setList.entries()) {
        const slot = ((i + 4 - j) % 3) - 1;
        for (let f = 0; f < changeTicks; f += 4) actor.swap(((slot + 2) % 3) - 1, slot, f / changeTicks, false);
        for (let t = 0; t < songLength(song); t += 0.18) {
          actor.perform(song, beatAt(song, t), slot, false);
          const y = foot.getWorldPosition(w).y;
          if (!Number.isFinite(y) || y < 0.063 || y > 0.54) throw Error(lead + ' misplaced foot at ' + t);
        }
      }
      a.dispose();
      street.dispose();
    }
    trimCastCache();
    expect(liveActors()).toBe(n);
    expect(heights[1]!).toBeGreaterThan(heights[0]!);
    expect(heights[0]!).toBeGreaterThan(heights[2]!);
  });
});
