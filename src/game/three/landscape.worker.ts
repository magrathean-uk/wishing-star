import { Elevation } from './land.ts';
import { patchData, type RequestPatch, type PreparedPatch } from './patchData.ts';

let surface: Elevation;
self.onmessage = ({ data: request }: MessageEvent<RequestPatch>) => {
  if ('map' in request) {
    const { area, width, cells } = request.map;
    surface = new Elevation(area, width, cells);
    return;
  }
  const { key, sub } = request;
  const data = patchData(surface, key, sub);
  const transfer = [data.pos.buffer, data.normals.buffer, data.colors.buffer, data.indices.buffer];
  if (data.lawn) transfer.push(data.lawn.buffer);
  self.postMessage({ key, data } satisfies PreparedPatch, { transfer });
};
