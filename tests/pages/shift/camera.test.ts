import {
  architecture, Game, fixed, liftDrop, relay, relayDepth, ductPosition, ventilation,
} from '../../../src/entities/shift';
import { expect, it } from 'vitest';
import platform from '../../../art/shift/platform.bounds.json';
import { rackParcel } from '../../../src/pages/shift/warehouseKit.json';
import { roomFrames, shaftFrame } from '../../../src/pages/shift/framing';
const { rooms } = architecture;
import { RoomCamera, type Bounds } from '../../../src/pages/shift/camera';
import { ventFrame, ventHit, ventBounds } from '../../../src/pages/shift/ventilation';
import { propOpacity, revealRen, riderOnLift, roomReveal } from '../../../src/pages/shift/occlusion';
import {
  project,
  centerU,
  centerV,
  hitsRack, hitsGrille,
  hitsCart, cartGrip, hitsCartGrip,
  hitsComputer,
  roomWidth,
  roomHeight,
} from '../../../src/pages/shift/projection';

const portrait = { x: 0, y: 138, width: 390, height: 462 };
const landscape = { x: 44, y: 5, width: 455, height: 364 };

it('keeps the top of the parcel clear of the projected receiving door sill', () => {
  const sill = project({ ...architecture.portal, z: 0 });
  // The door runs along X. Its front trims extend 0.175 tiles towards the rack.
  for (const side of [-1, 1]) {
    const top = project({
      x: fixed.tunnel.x + side * rackParcel.w / 2,
      y: fixed.tunnel.y - rackParcel.d / 2,
      z: 1.21 + rackParcel.h + .012, // shelf, carton and tape
    });
    const bottom = sill.v + (top.u - sill.u) / 2 + .175 * 96;
    expect(top.v - bottom).toBeGreaterThan(16);
  }
});

// Projected silhouettes of the current scenes. A blank margin around an
// asset must not contribute to the fit.
const { roof, rim, ...shaft } = shaftFrame;
const warehouse = { ...shaft, bottom: roomFrames.hall.bottom };
const receiving = roomFrames.bay;
it('keeps the common doorway on a straight path between differently scaled room fits', () => {
  const camera = new RoomCamera(warehouse);
  camera.fit(1437, 778, { x: 29, y: 83, width: 1039, height: 681 });
  const offset = { x: 1056, y: -144 };
  const a = { x: camera.x, y: camera.y, s: camera.s };
  camera.focus(receiving);
  const b = { x: camera.x - offset.x * camera.s, y: camera.y - offset.y * camera.s, s: camera.s };
  expect(a.s).not.toBeCloseTo(b.s);
  for (const t of [0, .25, .5, .75, 1, .75, .5, .25, 0]) {
    camera.focus(warehouse, receiving, t, offset);
    expect(camera.x).toBeCloseTo(a.x + (b.x - a.x) * t);
    expect(camera.y).toBeCloseTo(a.y + (b.y - a.y) * t);
    expect(camera.s).toBeCloseTo(a.s + (b.s - a.s) * t);
  }
});

function edges(camera: RoomCamera, bounds: Bounds) {
  const x = camera.w / 2 + camera.x, y = camera.h / 2 + camera.y;
  return {
    left: x + (bounds.left - centerU) * camera.s,
    right: x + (bounds.right - centerU) * camera.s,
    top: y + (bounds.top - centerV) * camera.s,
    bottom: y + (bounds.bottom - centerV) * camera.s,
  };
}

it('uses a new room’s own projected bounds, including an off-centre origin', () => {
  const camera = new RoomCamera(shaftFrame);
  camera.fit(412, 840, { x: 0, y: 120, width: 412, height: 600 });
  const scene = { left: 620, top: 40, right: 1320, bottom: 740 };
  camera.focus(scene);
  const a = edges(camera, scene);
  expect(a.left).toBeCloseTo(2);
  expect(a.right).toBeCloseTo(410);
  expect((a.top + a.bottom) / 2).toBeCloseTo(420);
  const moved = { left: 0, top: 500, right: 700, bottom: 1200 };
  camera.focus(moved);
  const b = edges(camera, moved);
  expect(b.left).toBeCloseTo(a.left);
  expect(b.top).toBeCloseTo(a.top);
});

it('uses the rendered deck edge only for the raised warehouse floor', () => {
  expect(roomFrames.hall.bottom).toBeCloseTo(project({ ...fixed.lift, z: 0 }).v + platform.bottom);
  expect(shaftFrame.bottom).toBeGreaterThan(roomFrames.hall.bottom);
  expect(roomFrames.hall.top).toBe(shaftFrame.top);
});

it.each([0.18, 0.238, 0.58])(
  'distinguishes both monitors and keyboards from the aisle at scale %f',
  (scale) => {
    const origin = project({ ...fixed.computer, z: 0 });
    const base = { x: 251.6, y: 379.2 };
    function tap(x: number, y: number, z: number) {
      const point = project({ x, y, z });
      return hitsComputer(
        {
          x: Math.round(base.x + (point.u - origin.u) * scale),
          y: Math.round(base.y + (point.v - origin.v) * scale),
        },
        base,
        scale,
      );
    }
    for (const x of [4.52, 5.39]) {
      expect(tap(x, 0.22, 1.46)).toBe(true);
      expect(tap(x, 0.39, 1.06)).toBe(true);
      expect(tap(x, 0.46, 0.52)).toBe(false);
    }
    for (let x = 4; x <= 7; x++) expect(tap(x, 1, 0)).toBe(false);
    expect(tap(7, 0.65, 1.42)).toBe(false);
    expect(tap(3.5, 1, 1.07)).toBe(false);
  },
);

it.each([portrait, landscape, { x: 26, y: 83, width: 889, height: 703 }])(
  'keeps the theft button near the actors and out of the HUD in a $width px play area',
  (frame) => {
    const camera = new RoomCamera(shaftFrame);
    camera.fit(1280, 844, frame);
    camera.focus(roomFrames.hall);
    const { x, y, width, height } = frame;
    const ren = { x: x + width / 2, y: y + height * 0.6 };
    const guard = { x: ren.x + 35, y: ren.y - 20 };
    const above = camera.theftPrompt(guard, ren, false)!;
    expect(Math.abs(above.left + 26 - guard.x)).toBeLessThanOrEqual(0.5);
    expect(above.top + 52).toBeLessThan(guard.y - 260 * camera.s);
    camera.scale(2.45);
    for (const point of [
      { x: x + 1, y: y + 23 },
      { x: x + width - 2, y: y + 15 },
    ]) {
      const side = camera.theftPrompt(point, ren, false)!;
      expect(side.side).toBe(true);
      expect(side.left).toBeGreaterThanOrEqual(x);
      expect(side.left + 52).toBeLessThanOrEqual(x + width);
      expect(side.top).toBeGreaterThanOrEqual(y);
      expect(side.top + 52).toBeLessThanOrEqual(y + height);
    }
    const outside = { x: x + width + 15, y: ren.y };
    expect(camera.theftPrompt(outside, ren, false)).toEqual(camera.theftPrompt(ren, ren, false));
    expect(camera.theftPrompt(outside, outside, false)).toBeUndefined();
  },
);

it('fades only foreground objects overlapping Ren in the camera projection', () => {
  const ren = { x: 5, y: 2 };
  const front = { x: 6, y: 3 };
  expect(propOpacity(ren, front, 270, 94)).toBeCloseTo(0.35);
  expect(propOpacity(ren, front, 185, 80, true)).toBe(1);
  expect(propOpacity({ x: 0, y: -2 }, fixed.case, 185, 80, true)).toBe(1);
  expect(propOpacity(front, ren, 200, 94)).toBe(1);
  expect(propOpacity(ren, { x: 7, y: 2 }, 200, 94)).toBe(1);
  expect(propOpacity(ren, { x: 7, y: 4 }, 130, 94)).toBe(1);
});

it('keeps low cover opaque until it obscures the upper body', () => {
  const g = new Game();
  g.started = true;
  const { v } = project({ ...g.player.pos, z: 0 });
  const depth = new Uint8ClampedArray(roomWidth * roomHeight).fill(255);
  const cover = (height: number) => depth.fill(0, Math.round(v - height) * roomWidth);
  cover(85);
  expect(roomReveal(g, depth)).toBe(0);
  g.player.quiet = true;
  expect(roomReveal(g, depth)).toBe(0);
  cover(110);
  expect(roomReveal(g, depth)).toBeGreaterThan(0);
  g.player.quiet = false;
  expect(roomReveal(g, depth)).toBe(0);
  cover(250);
  expect(roomReveal(g, depth)).toBe(1);
});

it('keeps the room intact before play, inside a locker and during extraction', () => {
  const g = new Game();
  expect(revealRen(g)).toBe(false);
  g.started = true;
  expect(revealRen(g)).toBe(true);
  g.player.hidden = true;
  expect(revealRen(g)).toBe(false);
  g.player.hidden = false;
  g.lift.departing = true;
  expect(revealRen(g)).toBe(false);
});

it.each([0.187, 0.238, 0.52])('distinguishes the load from the adjacent floor at scale %f', (s) => {
  const pixel = (x: number, y: number) => {
    const { u, v } = project({ x, y, z: 0 });
    return { x: 67 + (u - centerU) * s, y: 228 + (v - centerV) * s };
  };
  for (const x of [2, 3, 4, 5]) {
    const base = pixel(x, 5);
    expect(hitsCart(base, base, s)).toBe(true);
    for (const p of [pixel(x - 1, 4), pixel(x - 2, 3)]) {
      for (const dx of [-5, 0, 5]) {
        expect(hitsCart({ ...p, x: p.x + dx }, base, s)).toBe(true);
      }
    }
    for (const p of [pixel(x - 1, 5), pixel(x, 4), pixel(x - 1, 3), pixel(x - 2, 4)]) {
      expect(hitsCart(p, base, s)).toBe(false);
    }
  }
});

it.each([
  [390, 844, portrait],
  [844, 390, landscape],
  [320, 568, { x: 0, y: 105, width: 320, height: 257 }],
  [1366, 800, { x: 28, y: 83, width: 970, height: 698 }],
] as const)('frames the room between the controls on a %i by %i canvas', (w, h, r) => {
  const camera = new RoomCamera(shaftFrame);
  camera.fit(w, h, r);
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  for (const bounds of [shaft, warehouse, receiving]) {
    camera.focus(bounds);
    const fitted = edges(camera,bounds);
    camera.pan(-500,800);
    expect(edges(camera,bounds).left).toBeLessThan(fitted.left);
    expect(edges(camera,bounds).top).toBeGreaterThan(fitted.top);
    camera.scale(1);
    const box = edges(camera, bounds);
    expect((box.left + box.right) / 2).toBeCloseTo(x);
    expect(box.left).toBeGreaterThanOrEqual(r.x);
    expect(box.right).toBeLessThanOrEqual(r.x + r.width);
    expect(box.top).toBeGreaterThanOrEqual(r.y + 9.99);
    expect(box.bottom).toBeLessThanOrEqual(r.y + r.height - 9.99);
    // Either the room nearly fills the width or the vertical inset limits it.
    expect(Math.min(box.left - r.x, box.top - r.y, r.y + r.height - box.bottom)).toBeLessThan(19);
    if (box.left - r.x > 3) expect((box.top + box.bottom) / 2).toBeCloseTo(y);
  }
  camera.focus(warehouse);
  const initial = edges(camera, warehouse);
  camera.scale(3);
  expect(camera.zoom).toBe(2.5);
  for (const point of Object.values(fixed)) {
    for (const z of [0, 2.4]) {
      const { u, v } = project({ ...point, z });
      const dx = (u - centerU) * camera.s,
        dy = (v - centerV) * camera.s;
      camera.pan(x - (w / 2 + camera.x + dx), y - (h / 2 + camera.y + dy));
      expect(Math.abs(w / 2 + camera.x + dx - x)).toBeLessThan(r.width / 2 - 20);
      expect(Math.abs(h / 2 + camera.y + dy - y)).toBeLessThan(r.height / 2 - 20);
    }
  }
  camera.scale(1);
  expect(edges(camera, warehouse)).toEqual(initial);
});

it.each([
  { width: 397, height: 699, stage: { x: 0, y: 110, width: 397, height: 415 }, space: { top: 86, bottom: 572 } },
  { width: 394, height: 694, stage: { x: 0, y: 109, width: 394, height: 411 }, space: { top: 85, bottom: 567 } },
  { width: 399, height: 690, stage: { x: 0, y: 109, width: 399, height: 407 }, space: { top: 85, bottom: 563 } },
  { width: 1437, height: 778, stage: { x: 29, y: 83, width: 1039, height: 681 }, space: { top: 0, bottom: 778 } },
  { width: 1024, height: 768, stage: { x: 20, y: 83, width: 643, height: 671 }, space: { top: 0, bottom: 768 } },
  { width: 320, height: 568, stage: { x: 0, y: 107, width: 320, height: 287 }, space: { top: 83, bottom: 441 } },
])('fits the actual room exports at $width × $height without moving the HUD', ({ width, height, stage, space }) => {
  const camera = new RoomCamera(shaftFrame);
  camera.fit(width, height, stage, space);
  const hall = roomFrames.hall;
  camera.focus(hall);
  const deck = edges(camera, hall);
  expect(deck.top).toBeGreaterThanOrEqual(space.top + 9.99);
  expect(deck.bottom).toBeLessThanOrEqual(space.bottom - 9.99);
  expect(deck.left + hall.rim * camera.s).toBeGreaterThanOrEqual(stage.x);
  expect(deck.right - hall.rim * camera.s).toBeLessThanOrEqual(stage.x + stage.width);
  camera.pan(-100, 100);
  expect(edges(camera,hall).left).toBeCloseTo(deck.left - 100);
  camera.fit(width,height,stage,space);
  expect(edges(camera,hall).left).toBeCloseTo(deck.left - 100);
  camera.scale(1);
  expect(edges(camera, hall)).toEqual(deck);
  camera.focus(hall, receiving, 1);
  const bay = edges(camera, receiving);
  expect(bay.top).toBeGreaterThanOrEqual(stage.y + 9.99);
  expect(bay.bottom).toBeLessThanOrEqual(space.bottom - 9.99);
  expect(bay.left).toBeGreaterThanOrEqual(stage.x);
  expect(bay.right).toBeLessThanOrEqual(stage.x + stage.width + 1e-6);
  expect((bay.left + bay.right) / 2).toBeCloseTo(stage.x + stage.width / 2);
  if (width === stage.width) {
    expect(bay.right - bay.left).toBeCloseTo(width - 4);
    expect((bay.top + bay.bottom) / 2).toBeCloseTo(height / 2);
  } else {
    expect(Math.max((bay.right - bay.left) / stage.width, (bay.bottom - bay.top) / stage.height))
      .toBeGreaterThan(.97);
  }
  const targets = Object.values(rooms.bay.panels).map(m => ({ ...m.panel, z: m.height }));
  targets.push({ x: 2, y: 7.5, z: 1.2 }, { x: 0, y: 6, z: 0 }, { x: 4, y: -2, z: 0 });
  for (const target of targets) {
    const { u, v } = project(target);
    const x = width / 2 + camera.x + (u - centerU) * camera.s;
    const y = height / 2 + camera.y + (v - centerV) * camera.s;
    expect(x).toBeGreaterThan(stage.x + 12);
    expect(x).toBeLessThan(stage.x + stage.width - 12);
    expect(y).toBeGreaterThan(stage.y);
    expect(y).toBeLessThan(stage.y + stage.height);
  }
  expect(camera.frame).toEqual(stage);
});

it('keeps the pinched point between both fingers and recentres on rotation at overview', () => {
  const camera = new RoomCamera(shaftFrame);
  camera.fit(390, 844, portrait);
  camera.focus(receiving);
  const u = (160 - 195 - camera.x) / camera.s,
    v = (380 - 422 - camera.y) / camera.s;
  camera.scale(2, { x: 160, y: 380 }, { x: 185, y: 395 });
  expect(195 + camera.x + u * camera.s).toBeCloseTo(185);
  expect(422 + camera.y + v * camera.s).toBeCloseTo(395);
  camera.fit(844, 390, landscape);
  expect(camera.zoom).toBe(2);
  camera.scale(0.75);
  expect(camera.zoom).toBe(.85);
  camera.scale(1);
  expect(camera.zoom).toBe(1);
  const box = edges(camera, receiving);
  expect((box.left + box.right) / 2).toBeCloseTo(landscape.x + landscape.width / 2);
  expect((box.top + box.bottom) / 2).toBeCloseTo(landscape.y + landscape.height / 2);
});

it.each([[320, 296], [375, 396], [390, 530], [508, 379]])(
  'uses a single smooth transform for the entire lift ride at %i by %i', (width, height) => {
    const camera = new RoomCamera(shaftFrame);
    camera.fit(width, height, { x: 0, y: 0, width, height });
    camera.focus(shaft);
    const start = edges(camera, warehouse);
    const far = camera.s;
    camera.focus(warehouse);
    const end = edges(camera, warehouse);
    const near = camera.s;
    expect(near).toBeGreaterThanOrEqual(far);
    const game = new Game();
    game.lift.board();
    for (let i = 0; i < 120; i++) {
      game.advanceFrame(.012);
      const lower = Math.max(0, -game.lift.platformHeight / liftDrop);
      camera.focus(warehouse, shaft, lower);
      const box = edges(camera, warehouse);
      expect(camera.s).toBeCloseTo(near + (far - near) * lower, 9);
      expect(box.top).toBeCloseTo(end.top + (start.top - end.top) * lower, 8);
      expect(box.bottom).toBeCloseTo(end.bottom + (start.bottom - end.bottom) * lower, 8);
      expect(box.top).toBeGreaterThanOrEqual(9.99);
      const deck = project({ ...fixed.lift, z: game.lift.platformHeight });
      expect(height / 2 + camera.y + (deck.v + platform.bottom - centerV) * camera.s).toBeLessThan(height - 9.9);
    }
    expect(game.lift.ascending).toBe(false);
  },
);

it('centres both rooms on the phone when there is space between controls', () => {
  const camera = new RoomCamera(shaftFrame);
  camera.fit(390, 844, { x: 0, y: 138, width: 390, height: 530 });
  for (const bounds of [warehouse, receiving]) {
    camera.focus(bounds);
    const box = edges(camera, bounds);
    expect((box.top + box.bottom) / 2).toBeCloseTo(422);
    expect(box.right - box.left).toBeGreaterThan(384);
  }
});

it.each([portrait, { ...portrait, height: 530 }, landscape, { x: 0, y: 110, width: 320, height: 256 }])(
  'fits the lower sill and keeps B1 floor and wall controls reachable between panels',
  (frame) => {
    const camera = new RoomCamera(shaftFrame);
    camera.fit(frame.width, frame.height, frame);
    camera.focus(shaft);
    const sill = project({ x: 8.61, y: 8.61, z: -4 });
    expect(sill.v).toBeLessThan(2440);
    expect((sill.v - camera.pivotV) * camera.s).toBeLessThan(frame.height / 2);
    camera.focus(warehouse);
    const before = camera.s;
    camera.focus(shaft);
    expect(camera.pivotV).toBe(centerV);
    expect(camera.s).toBeLessThanOrEqual(before);
    expect(camera.zoom).toBe(1);
    for (const p of [
      { ...relay.exit, z: 0.12 - relayDepth },
      { ...relay.exit, z: 3.62 - relayDepth },
      { ...fixed.door, z: 1.5 },
    ]) {
      const { u, v } = project(p);
      expect(Math.abs(v - camera.pivotV) * camera.s + 23).toBeLessThan(frame.height / 2);
      expect(Math.abs(u - centerU) * camera.s + 23).toBeLessThan(frame.width / 2);
    }
    const g = new Game();
    g.ventilation.inside = true;
    camera.focus(ventBounds);
    const f = ventFrame(camera);
    const limits = edges(camera, ventBounds);
    expect(limits.left).toBeGreaterThanOrEqual(frame.x);
    expect(limits.right).toBeLessThanOrEqual(frame.x+frame.width);
    expect(limits.top).toBeGreaterThanOrEqual(frame.y);
    expect(limits.bottom).toBeLessThanOrEqual(frame.y+frame.height);
    const pixel = (p: typeof fixed.service) => {
      const {u,v} = project({...p,z:-relayDepth});
      return {x: camera.w/2+camera.x+(u-centerU)*f.s, y: camera.h/2+camera.y+(v-centerV)*f.s};
    };
    for(const pos of ventilation.tiles) {
      expect(ventHit(camera, g, pixel(ductPosition(pos)))).toEqual(pos);
    }
    for (const [action, pos] of Object.entries(relay)) {
      const {x,y} = pixel(pos);
      const control = action === 'wires'
        ? {x:x+115*f.s, y:y-90*f.s} // K-17 faces +Y, unlike the +X equipment.
        : {x:x-48*f.s, y:y-96*f.s};
      expect(camera.contains(control)).toBe(true);
      expect(ventHit(camera, g, control)).toBe(action);
    }
    camera.focus(warehouse);
    expect(camera.pivotV).toBe(centerV);
  },
);

it.each([
  [390, 844, 138, 462],
  [320, 568, 110, 296],
])(
  'keeps the visible rack and floor distinct on a %i by %i phone after camera gestures',
  (w, h, top, height) => {
    const camera = new RoomCamera(shaftFrame);
    camera.fit(w, h, { x: 0, y: top, width: w, height });
    camera.focus(warehouse);
    const pixel = (x: number, y: number, z = 0) => {
      const p = project({ x, y, z });
      return {
        x: w / 2 + camera.x + (p.u - centerU) * camera.s,
        y: h / 2 + camera.y + (p.v - centerV) * camera.s,
      };
    };
    for (const zoom of [1, 1.55, 2.45]) {
      camera.scale(zoom);
      camera.pan(-97, 34);
      const base = pixel(fixed.tunnel.x, fixed.tunnel.y);
      // Points on the two open faces, including the ribbon, sill and outer frame.
      for (const p of [
        pixel(7.71, 3.61, 0.9),
        pixel(8, 3.54, 0.55),
        pixel(8, 3.61, 0.08),
        pixel(8.47, 2.76, 0.7),
        pixel(8, 2.52, 0.46),
      ]) {
        expect(hitsRack(p, base, camera.s)).toBe(true);
      }
      for (const floor of [pixel(8, 4), pixel(8, 2), pixel(7, 4), pixel(8.08, 3.9), pixel(8.2, 2.08)]) {
        expect(hitsRack(floor, base, camera.s)).toBe(false);
      }
    }
  },
);


it('bypasses the static floor only while Ren rides the lift below the warehouse', () => {
  const g = new Game();
  expect(riderOnLift(g)).toBe(true);
  g.lift.board();
  g.advanceFrame(.4);
  expect(riderOnLift(g)).toBe(true);
  g.advanceFrame(3);
  expect(riderOnLift(g)).toBe(false);
  g.lift.departing = true;
  g.advanceFrame(.4);
  expect(riderOnLift(g)).toBe(true);
  g.player.pos = fixed.service;
  expect(riderOnLift(g)).toBe(false);
});

it.each([.159, .187, .258, .52])('keeps the marked cart grip usable without stealing floor taps at %f', s => {
  const base = { x: 120, y: 300 };
  expect(cartGrip(base, s, () => false)).toBeUndefined();
  for (const index of [0, 1]) {
    let candidate = 0;
    const grip = cartGrip(base, s, () => candidate++ === index)!;
    for (const [dx, dy] of [[0, 0], [-6, 0], [6, 0], [0, -6], [0, 6]]) {
      expect(hitsCartGrip({ x: grip.x + dx, y: grip.y + dy }, grip)).toBe(true);
    }
    for (const y of [-96, -192]) {
      for (const dx of [-5, 0, 5]) {
        const p = { x: base.x + dx, y: base.y + s * y };
        expect(hitsCartGrip(p, grip)).toBe(false);
      }
    }
    for (const x of [-96, 96]) for (const y of [-48, 48]) {
      expect(hitsCartGrip({x: base.x + x * s, y: base.y + y * s}, grip)).toBe(false);
    }
  }
});

it.each([.19, .26, .63])('accepts taps along the whole grille without taking the next tile at %f', s => {
  const center = { x: 120, y: 210 };
  const hit = (x: number, y: number) => hitsGrille({ x: center.x + x*s, y: center.y + y*s }, center, s);
  for (const sign of [-1, 1]) {
    expect(hit(88*sign, 0)).toBe(true);
    expect(hit(0, 44*sign)).toBe(true);
    expect(hit(44*sign, 22)).toBe(true);
    expect(hit(96*sign, 48)).toBe(false);
  }
});

it.each([30,60,120])('clears manual pan at 1× during a floor change at %i fps', fps => {
  const view = new RoomCamera(roomFrames.hall);
  view.fit(390,844,portrait);
  const start = [view.x,view.y];
  view.pan(55,-40);
  expect(view.shifted).toBe(true);
  for (let frame=0;frame<fps;frame++) view.easePan(12/fps);
  expect(view.shifted).toBe(false);
  expect([view.x,view.y]).toEqual(start);
});
