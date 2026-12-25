import type { DepthPass } from './projection';

// The same 14-byte vertex layout, bone transforms and orthographic camera as figures.ts.
// Keep the fallback at native mission resolution even on a large workshop canvas.
const size = 384;
export function meshBuffers(data: ArrayBuffer) {
  const count = new DataView(data).getUint32(0, true);
  return { count, vertices: new DataView(data, 4, count * 14), indices: new Uint16Array(data, 4 + count * 14) };
}

export function softwareStage(data: ArrayBuffer[], room?: DepthPass, vent?: DepthPass, bay?: DepthPass,
  zBuffer = new Float32Array(size * size)) {
  const models = data.map(meshBuffers);
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  const ctx = surface.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const pixels = image.data;
  if (zBuffer.length !== size*size) throw Error("Invalid stage depth buffer");
  const capacity = Math.max(...models.map(m => m.count));
  const u = new Float32Array(capacity), v = new Float32Array(capacity);
  const depth = new Float32Array(capacity), light = new Float32Array(capacity);

  return (model: number, bones: Float32Array, yaw: number, anchor = { u: 0, v: 0, depth: 40 },
    below = false, dark = false, cloak = 0, reveal = 0, receiving = false, second = false, obstruction = 1) => {
    const { count, vertices, indices } = models[model];
    const pass = receiving ? bay : below ? vent : room;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    zBuffer.fill(Infinity);
    pixels.fill(0);
    for (let i = 0; i < count; i++) {
      const o = 14 * i, b = 16 * vertices.getUint8(o + 9);
      if (!bones[b + 15]) {
        depth[i] = Infinity;
        continue;
      }
      const x = vertices.getInt16(o, true) * .01, y = vertices.getInt16(o + 2, true) * .01, z = vertices.getInt16(o + 4, true) * .01;
      const a = bones[b] * x + bones[b+4] * y + bones[b+8] * z + bones[b+12];
      const d = bones[b+1] * x + bones[b+5] * y + bones[b+9] * z + bones[b+13];
      const h = (bones[b+2] * x + bones[b+6] * y + bones[b+10] * z + bones[b+14]) * .0119;
      const px = (cos * a + sin * d) * .0119, py = (cos * d - sin * a) * .0119;
      u[i] = 192 + 96 * (px - py);
      v[i] = 304 + 48 * (px + py) - 117.5755 * h;
      depth[i] = anchor.depth - .612372 * (px + py) - .5 * h;

      const nx = vertices.getInt8(o+6), ny = vertices.getInt8(o+7), nz = vertices.getInt8(o+8);
      const ax = bones[b]*nx + bones[b+4]*ny + bones[b+8]*nz;
      const ay = bones[b+1]*nx + bones[b+5]*ny + bones[b+9]*nz;
      const az = bones[b+2]*nx + bones[b+6]*ny + bones[b+10]*nz;
      const key = (-.21*(cos*ax+sin*ay) + .78*(cos*ay-sin*ax) + .96*az) / 160;
      light[i] = vertices.getUint8(o+13) === 2 ? 1.35 : Math.min(1.12, Math.max(.41, .72 + key * .64));
    }

    // Test barycentric depth against both the actor and the static room.
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j], b = indices[j+1], c = indices[j+2];
      if (!Number.isFinite(depth[a] + depth[b] + depth[c])) continue;
      const bx = u[b] - u[a], by = v[b] - v[a], cx = u[c] - u[a], cy = v[c] - v[a];
      const det = bx * cy - by * cx;
      if (Math.abs(det) < .001) continue;
      const x0 = Math.max(0, Math.floor(Math.min(u[a], u[b], u[c])));
      const x1 = Math.min(size, Math.ceil(Math.max(u[a], u[b], u[c])));
      const y0 = Math.max(0, Math.floor(Math.min(v[a], v[b], v[c])));
      const y1 = Math.min(size, Math.ceil(Math.max(v[a], v[b], v[c])));
      const o = 14 * a;
      let r = vertices.getUint8(o+10), g = vertices.getUint8(o+11), blue = vertices.getUint8(o+12);
      if (second && ((r > blue*1.35 && r > g*1.25) || (vertices.getUint8(o+9) === 25 && r > 89))) {
        blue = Math.max(100, r);
        g = blue * .84;
        r = blue * .09;
      }
      const shade = (light[a] + light[b] + light[c]) / 3;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const dx = x + .5 - u[a], dy = y + .5 - v[a];
          const w1 = (dx * cy - dy * cx) / det, w2 = (dy * bx - dx * by) / det;
          if (w1 < 0 || w2 < 0 || w1+w2 > 1) continue;
          const z = depth[a]*(1-w1-w2) + depth[b]*w1 + depth[c]*w2;
          const i = y * size + x;
          if (z >= zBuffer[i]) continue;
          zBuffer[i] = z;
          let alpha = 1;
          if (pass) {
            const col = Math.floor(anchor.u - pass.u + x - 192);
            const row = Math.floor(anchor.v - pass.v + y - 304);
            if (col >= 0 && col < pass.width && row >= 0 && row < pass.height &&
                32.07 + pass.pixels[row * pass.width + col] / 16 < z) {
              alpha = 1 - obstruction * (1 - .8 * reveal * Math.min(1, Math.max(.32, (304-y)/118)));
            }
          }
          pixels[i*4] = r * shade * (dark ? .46 : 1);
          pixels[i*4+1] = g * shade * (dark ? .69 : 1) + (cloak ? 90 : 0);
          pixels[i*4+2] = blue * shade * (dark ? .88 : 1) + (cloak ? 90 : 0);
          pixels[i*4+3] = 255 * alpha;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    return surface;
  };
}
