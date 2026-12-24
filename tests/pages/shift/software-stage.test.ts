import { afterEach, expect, it, vi } from 'vitest';
import { meshBuffers, softwareStage } from '../../../src/pages/shift/software-stage';

afterEach(() => { vi.unstubAllGlobals(); });

// A vertical triangle on joint 1, facing the camera at the actor's feet.
function fixture() {
  const mesh = new ArrayBuffer(4 + 3 * 14 + 6);
  new DataView(mesh).setUint32(0, 3, true);
  const { vertices, indices } = meshBuffers(mesh);
  indices.set([0, 1, 2]);
  for (const [i, x, z] of [[0, -1000, 0], [1, 1000, 0], [2, 0, 2000]]) {
    vertices.setInt16(i * 14, x, true);
    vertices.setInt16(i * 14 + 2, -x, true);
    vertices.setInt16(i * 14 + 4, z, true);
    vertices.setUint8(i * 14 + 9, 1);
    vertices.setUint8(i * 14 + 10, 255);
  }
  const bones = new Float32Array(32);
  for (const i of [16, 21, 26, 31]) bones[i] = 1;
  const data = new Uint8ClampedArray(384 * 384 * 4);
  const ctx = { createImageData: () => ({ data }), putImageData: () => {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const alpha = () => data[4 * (294 * 384 + 192) + 3];
  return { mesh, bones, alpha };
}

it('uses the animated joint transforms and clears hidden attachments', () => {
  const { mesh, bones, alpha } = fixture();
  const draw = softwareStage([mesh]);
  draw(0, bones, 0);
  expect(alpha()).toBe(255);
  bones[30] = 50;
  draw(0, bones, 0);
  expect(alpha()).toBe(0);
  bones[30] = bones[31] = 0;
  draw(0, bones, 0);
  expect(alpha()).toBe(0);
});

it('masks the same actor against the depth pass of each room', () => {
  const { mesh, bones, alpha } = fixture();
  const room = { u: 0, v: 0, width: 1, height: 1, pixels: new Uint8ClampedArray([0]) };
  const vent = { ...room, pixels: new Uint8ClampedArray([255]) };
  const draw = softwareStage([mesh], room, vent);
  const anchor = { u: 0, v: 10, depth: 40 };
  draw(0, bones, 0, anchor);
  expect(alpha()).toBe(0);
  draw(0, bones, 0, anchor, true);
  expect(alpha()).toBe(255);
});
