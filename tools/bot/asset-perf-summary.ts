// Summarise one or more reports from asset-perf.ts, retaining medians and observed ranges.
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) throw new Error('Supply one or more asset-perf JSON report paths');
const groups = new Map<string, number[]>();
function add(key: string, n: number) {
  if (!Number.isFinite(n)) return;
  const values = groups.get(key) ?? [];
  values.push(n);
  groups.set(key, values);
}
for (const file of files) {
  const report = JSON.parse(readFileSync(file, 'utf8'));
  if (report.version !== 1 || !Array.isArray(report.visits))
    throw new Error(`Invalid asset performance report: ${file}`);
  for (const visit of report.visits) {
    const worker = report.mode === 'hosted' && report.bypassWorker ? ' bypassing SW' : '';
    const prefix = `${report.mode}${worker} ${report.viewport.width}x${report.viewport.height} ${report.mbit} Mbit/s ${visit.cache}`;
    for (const point of visit.points) {
      for (const [key, val] of Object.entries({
        atMs: point.atMs,
        transferBytes: point.resources.transferBytes,
        encodedBytes: point.resources.encodedBytes,
        completed: point.resources.completed,
        requested: point.requested,
        declaredResponseBytes: point.declaredResponseBytes,
        textureBytes: point.texture.rgbaBytes,
      }))
        add(`${prefix} ${point.name} ${key}`, Number(val));
    }
    const markers = visit.points.at(-1)?.markers ?? {};
    for (const name of ['title', 'play', 'confirm', 'introStart', 'introEnd', 'playable'])
      if (typeof markers[name] === 'number') add(`${prefix} marker.${name}Ms`, markers[name]);
    if (typeof markers.playable === 'number' && typeof markers.play === 'number')
      add(`${prefix} play-to-playableMs`, markers.playable - markers.play);
    if (typeof markers.playable === 'number' && typeof markers.confirm === 'number')
      add(`${prefix} confirm-to-playableMs`, markers.playable - markers.confirm);
    add(`${prefix} heapUsedBytes`, Number(visit.heapUsedBytes));
    for (const transition of visit.transitions) {
      if (!transition.deltasMs?.length) continue;
      add(`${prefix} ${transition.destination} arrivalDelayMs`, transition.arrivalMs - transition.startMs);
      add(`${prefix} ${transition.destination} peakTextureBytes`, transition.peakTextureBytes);
      add(
        `${prefix} ${transition.destination} uploadBytes`,
        (transition.uploads ?? []).reduce((n: number, upload: { bytes: number }) => n + upload.bytes, 0),
      );
      add(`${prefix} ${transition.destination} uploadCount`, (transition.uploads ?? []).length);
      const sorted = [...transition.deltasMs].sort((a: number, b: number) => a - b);
      add(`${prefix} ${transition.destination} frameP95Ms`, sorted[Math.ceil(sorted.length * 0.95) - 1]);
      add(`${prefix} ${transition.destination} frameP99Ms`, sorted[Math.ceil(sorted.length * 0.99) - 1]);
      add(`${prefix} ${transition.destination} frameMaxMs`, sorted[sorted.length - 1]);
    }
  }
}
for (const [key, values] of groups) {
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  const median = values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
  console.log(
    `${key}: ${median.toFixed(2)} [${values[0]!.toFixed(2)}, ${values.at(-1)!.toFixed(2)}] n=${values.length}`,
  );
}
