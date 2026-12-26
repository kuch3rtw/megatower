import { readDepthPass } from '../../../shared/ren/depth';
import { createSilhouette } from '../../../shared/ren/tap';
import { duct, cardMount, steam, portal, pt, type Point } from '../../../entities/shift';
import { extractor as fanAsset } from '../warehouseKit.json';
import { makeFigures } from '../figures';
import { makeCutaway, openPassage } from '../occlusion';
import { project, roomWidth, centerU, onLiftStack, inFrontOfLocker, lockerHinge } from '../projection';
import type { SurfaceLayer } from './surface';
import type { ConesLayer } from './cones';

export type Prop = 'gate' | 'case' | 'cart';

export type AssetsLayer = ReturnType<typeof createAssetsLayer>;

export function createAssetsLayer(surfaceLayer: SurfaceLayer, conesLayer: ConesLayer) {
  const { world, camera, screen, resize, output } = surfaceLayer;
  const { prepareFloor, floorMask, bayFloorMask } = conesLayer;

  const images = import.meta.glob<string>('../../../../art/shift/*.{webp,png}', {
    eager: true,
    import: 'default',
  });
  const art: Record<string, HTMLImageElement> = {};
  const roomArt: Record<string, ImageBitmap | HTMLImageElement> = {};
  const dimmed: Record<string, HTMLCanvasElement> = {};

  const silhouette = createSilhouette();
  let actors: NonNullable<Awaited<ReturnType<typeof makeFigures>>>;

  // Depth is measured along the camera axis. The room stores 16 steps per
  // unit from 32, each prop stores 64 steps per unit relative to its foot.
  let roomDepth: Uint8ClampedArray, bayDepth: Uint8ClampedArray;
  let fanMask: Path2D, cabinetMask: Path2D, steamMask: Path2D;
  const steamMount = { p: pt(steam.x, (steam.from+steam.to)/2), height: 1.125 };
  const bayFan = fanAsset.mounts.bay;
  const fanMount = { p: pt(bayFan.x + fanAsset.faceOffset, bayFan.y), height: bayFan.height };
  // Sample the static depth pass once. Keep moving parts behind the return
  // wall and cargo, even while the camera pans through the doorway.
  function equipmentMask(depth: Uint8ClampedArray, mount: typeof cardMount, radius: number) {
    const mask = new Path2D();
    const step = 1 / 64;
    // Merge uninterrupted rows so antialiasing cannot stripe a glass pane.
    let fullRow: number | undefined;
    for (let y = -radius; y < radius; y += step) {
      let full = false;
      let start: number | undefined;
      for (let x = -radius; x <= radius; x += step) {
        const p = world(pt(mount.p.x, mount.p.y + x), mount.height + y);
        const z = 32 + depth[Math.round(p.v) * roomWidth + Math.round(p.u)] / 16;
        if (x < radius && z >= p.depth - .1) start ??= x;
        else if (start !== undefined) {
          full = start === -radius && x === radius;
          if (full) fullRow ??= y;
          else mask.rect(start, y, x - start, step);
          start = undefined;
        }
      }
      if (!full && fullRow !== undefined) {
        mask.rect(-radius, fullRow, 2*radius, y-fullRow);
        fullRow = undefined;
      }
    }
    if (fullRow !== undefined) mask.rect(-radius, fullRow, 2*radius, radius-fullRow);
    return mask;
  }
  let cutaway: ReturnType<typeof makeCutaway>;
  const props = new Map<Prop, ReturnType<typeof prepareProp>>();
  function prepareProp(id: Prop) {
    const { width: w, height: h } = art[id];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const stencil = document.createElement('canvas');
    stencil.width = w;
    stencil.height = h;
    const cut = stencil.getContext('2d')!;
    cut.drawImage(art[id + 'Depth'], 0, 0);
    delete art[id + 'Depth'];
    const bytes = cut.getImageData(0, 0, w, h).data;
    const mask = cut.createImageData(w, h);
    // Blender's portrait AUTO fit uses the vertical sensor. Only the cart
    // was rendered with the horizontal fit of the room camera.
    const scale = id === 'cart' ? 1 : w / h,
      pivot = h / 2 + (96 * Math.sqrt(1.5)) / scale;
    let key = '';
    // Reuse the prop depth and its current wall mask for picking. No GPU
    // readback on tap, and no invisible rectangle across the open entrance.
    function contains(tap: Point, foot: Point) {
      const s = camera.s * scale;
      const x = Math.floor((tap.x - foot.x) / s + w / 2);
      const y = Math.floor((tap.y - foot.y) / s + pivot);
      if (!key || x < 0 || x >= w || y < 0 || y >= h) return false;
      const i = (y * w + x) * 4;
      return bytes[i] !== 255 && !mask.data[i + 3];
    }
    function draw(p: Point, z: number, size: number, unmasked = false) {
      if (unmasked) {
        const a = screen(p, z), s = camera.s * scale * size;
        output.c.drawImage(art[id], a.x - w * 0.5 * s, a.y - pivot * s, w * s, h * s);
        return;
      }
      const origin = world(p, z),
        ratio = size * scale;
      const frame = [origin.u, origin.v, z, size, output.standby].join('/');
      if (frame !== key) {
        key = frame;
        ctx.clearRect(0, 0, w, h);
        if (id === 'cart') {
          ctx.save();
          ctx.translate(w / 2, pivot);
          ctx.scale(1, 0.5);
          const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 124);
          shade.addColorStop(0, '#04080bcc');
          shade.addColorStop(1, '#04080b00');
          ctx.fillStyle = shade;
          ctx.fillRect(-124, -124, 248, 248);
          ctx.restore();
        }
        ctx.drawImage(output.standby ? dimmed[id] : art[id], 0, 0);
        for (let y = 0; y < h; y++) {
          const row = Math.round(origin.v + (y - pivot) * ratio) * roomWidth;
          for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
            const sample = bytes[i];
            if (sample === 255 && id !== 'cart') continue;
            const local = sample === 255 ? (y - pivot) / 78.38 : (sample - 192) / 64;
            const sceneZ = 32 + roomDepth[row + Math.round(origin.u + (x - w / 2) * ratio)] / 16;
            mask.data[i + 3] = sceneZ + 0.065 < origin.depth + local * size ? 255 : 0;
          }
        }
        cut.putImageData(mask, 0, 0);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(stencil, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      const a = screen(p, z),
        s = camera.s * ratio;
      const left = a.x - w * .5 * s, top = a.y - pivot * s;
      output.c.drawImage(canvas, left, top, w*s, h*s);
      silhouette.cover(canvas,left,top,w*s,h*s,output.c.globalAlpha);
    }
    return { draw, contains };
  }
  // The door is painted in screen space, after the baked warehouse. Cache
  // its visible spans in room pixels, including the full swing and display.
  const hinge = project(lockerHinge);
  let lockerMask: Path2D;
  function buildLockerMask() {
    const mask = new Path2D();
    const left = Math.floor(hinge.u) - 160, right = Math.ceil(hinge.u) + 180;
    for (let v = Math.floor(hinge.v) - 380; v < hinge.v + 100; v++) {
      let start = left;
      for (let u = left; u <= right; u++) {
        if (u < right && !inFrontOfLocker(roomDepth[v * roomWidth + u])) continue;
        if (u > start) mask.rect(start - hinge.u, v - hinge.v, u - start, 1);
        start = u + 1;
      }
    }
    return mask;
  }
  function clipLocker() {
    const c = output.c, at = screen(lockerHinge);
    const transform = c.getTransform();
    c.translate(at.x, at.y);
    c.scale(camera.s, camera.s);
    c.clip(lockerMask);
    c.setTransform(transform);
  }
  function lockerCovered(p: Point) {
    const at = screen(lockerHinge);
    const u = Math.floor(hinge.u + (p.x - at.x) / camera.s);
    const v = Math.floor(hinge.v + (p.y - at.y) / camera.s);
    return inFrontOfLocker(roomDepth[v * roomWidth + u]);
  }
  function hitsLiftStack(p: Point) {
    const { w, h, x, y, s } = camera;
    const u = Math.floor((p.x - w / 2 - x) / s + centerU),
      v = Math.floor((p.y - h / 2 - y) / s + camera.pivotV);
    return onLiftStack(u, v, 32 + roomDepth[v * roomWidth + u] / 16);
  }
  async function loadArt(signal: AbortSignal) {
    await Promise.all(
      Object.entries(images).map(async ([file, src]) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        signal.throwIfAborted();
        const name = file.split('/').pop()!.split('.')[0];
        // Keep both sides decoded. Browsers can evict an unused WebP between
        // the initial decode and the first frame that reveals the next room.
        if (name === 'room' || name === 'standby' || name === 'receivingWatch' || name === 'ventilation') {
          const bitmap = typeof createImageBitmap === 'function' ? await createImageBitmap(img).catch(() => img) : img;
          if ('close' in bitmap) {
            if (signal.aborted) bitmap.close();
            else signal.addEventListener('abort', () => bitmap.close(), { once: true });
          }
          signal.throwIfAborted();
          roomArt[name] = bitmap;
        } else art[name] = img;
      }),
    );
  }
  async function preload(signal: AbortSignal) {
    await loadArt(signal);
    signal.throwIfAborted();
    // Bake the blue emergency fill and warm spill from the receiving sign
    // once, so crossing in the dark costs the same single background draw.
    const bay = roomArt.receivingWatch;
    const dark = dimmed.receivingWatch = document.createElement('canvas');
    dark.width = bay.width;
    dark.height = bay.height;
    const ctx = dark.getContext('2d')!;
    ctx.drawImage(bay, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#04143599';
    ctx.fillRect(0, 0, dark.width, dark.height);
    const sign = project({ x: .3, y: -2.3, z: 2.45 });
    const spill = ctx.createRadialGradient(sign.u, sign.v, 0, sign.u, sign.v, 370);
    spill.addColorStop(0, '#ff50204d');
    spill.addColorStop(1, '#ff502000');
    ctx.fillStyle = spill;
    ctx.fillRect(0, 0, dark.width, dark.height);
    // Tint mobile props once, keeping the per-frame cart and rail masks cheap.
    for (const id of ['cart', 'gate', 'case', 'platform', 'railing', 'barrel']) {
      const sheet = (dimmed[id] = document.createElement('canvas'));
      sheet.width = art[id].width;
      sheet.height = art[id].height;
      const ctx = sheet.getContext('2d')!;
      ctx.drawImage(art[id], 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = '#061d4277';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
    }
    const readDepth = (name: string, u = 0, v = 0) => {
      const pass = readDepthPass(art[name],u,v);
      delete art[name];
      return pass;
    };
    const room = readDepth('depth');
    const pivot = project(duct.pivot);
    const vent = readDepth('ventilationDepth',
      pivot.u - roomArt.ventilation.width/2, pivot.v - roomArt.ventilation.height/2);
    const mask = room.pixels;
    roomDepth = mask;
    lockerMask = buildLockerMask();
    cutaway = makeCutaway(mask);
    for (const id of ['cart', 'case', 'gate'] as const) props.set(id, prepareProp(id));
    prepareFloor(floorMask, mask, true);
    const receiving = readDepth('receivingWatchDepth');
    bayDepth = receiving.pixels;
    prepareFloor(bayFloorMask, bayDepth, false);
    fanMask = equipmentMask(receiving.pixels, fanMount, 1);
    cabinetMask = equipmentMask(receiving.pixels, cardMount, .5);
    steamMask = equipmentMask(receiving.pixels, steamMount, 1.75);
    const actorDepth = openPassage(room, portal);
    actors = await makeFigures(actorDepth, vent, receiving, signal);
    signal.throwIfAborted();
    resize();
  }

  return {
    preload, clipLocker, lockerCovered, hitsLiftStack, art, props, get roomDepth() { return roomDepth; },
    silhouette, roomArt, dimmed,
    actors(...args: Parameters<typeof actors>) {
      const [ctx,,npc] = args;
      const {frame,x,y} = actors(...args);
      const m = ctx.getTransform();
      const dpi = ctx.canvas.width / camera.w;
      const left = (x*m.a+m.e)/dpi, top = (y*m.d+m.f)/dpi, side = 384*m.a/dpi;
      if (npc) silhouette.cover(frame,left,top,side,side,ctx.globalAlpha);
      else silhouette.paint(frame,left,top,side);
    },
    get cabinetMask() { return cabinetMask; }, fanMount, get fanMask() { return fanMask; },
    steamMount, get steamMask() { return steamMask; }, get bayDepth() { return bayDepth; },
    get cutaway() { return cutaway; },
  };
}
