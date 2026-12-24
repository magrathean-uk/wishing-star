/** decodeAudioData in both forms: older WebKit only has the callback one, newer ones both */
export function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      if (p && typeof p.then === 'function') p.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}

// Some WebKit decoders keep the encoder's leading and trailing silence.
// Measure the first transient once, in the context's actual sample rate.
// Total duration alone can't tell us how much padding is at each end.
export function leadingPadding(
  buffer: Pick<AudioBuffer, 'duration' | 'sampleRate' | 'getChannelData'>,
  duration: number,
  expected: number,
  threshold: number,
): number {
  const extra = buffer.duration - duration;
  if (extra < 0.001 || !buffer.getChannelData) return 0;
  const samples = buffer.getChannelData(0);
  const end = Math.min(samples.length, Math.ceil((expected + extra + 0.001) * buffer.sampleRate));
  for (let i = 0; i < end; i++) {
    if (Math.abs(samples[i]!) <= threshold) continue;
    const shift = Math.round((i / buffer.sampleRate - expected) * 1000) / 1000;
    return shift > 0 && shift <= extra + 0.001 ? shift : 0;
  }
  return 0;
}

/** The same work, but it fails once it has taken `ms`: a stalled download must not hold up what replaces it. */
export function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sound too slow')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
