import { duct, cardMount, steam, portal, pt, type Point } from '../../../entities/shift';
import { extractor as fanAsset } from '../warehouseKit.json';
import { makeFigures } from '../figures';
import { makeCutaway, openPassage } from '../occlusion';
import { project, roomWidth, centerU } from '../projection';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { ConesLayer } from './cones';

export type Prop = 'gate' | 'case' | 'cart';

export type AssetsLayer = ReturnType<typeof createAssetsLayer>;

export function createAssetsLayer(surfaceLayer: SurfaceLayer, paintLayer: PaintLayer, conesLayer: ConesLayer) {
  const { world, camera, screen, resize, output } = surfaceLayer;
  const { line } = paintLayer;
  const { prepareFloor, floorMask, bayFloorMask } = conesLayer;

  const images = import.meta.glob<string>('../../../../art/shift/*.{webp,png}', {
    eager: true,
    import: 'default',
  });
  const art: Record<string, HTMLImageElement> = {};
  const roomArt: Record<string, ImageBitmap | HTMLImageElement> = {};
  const dimmed: Record<string, HTMLCanvasElement> = {};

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
  let spriteActors = false;
  const props = new Map<Prop, ReturnType<typeof prepareProp>>();
  // A low travelling backstop on the rails. Remove this attachment when
  // reverse travel returns. It has no collision or interaction of its own.
  function cartBackstop(c: CanvasRenderingContext2D) {
    const steel = output.standby ? '#26354b' : '#435060';
    const yellow = output.standby ? '#956135' : '#ffb338';
    const edge = output.standby ? '#b88450' : '#ffe09c';
    const black = '#101b29';
    const origin = world(pt(0, 0));
    const p = (x: number, y: number, z: number) => {
      const { u, v } = world(pt(x - .98, y), z);
      return pt(u - origin.u, v - origin.v);
    };
    const face = (color: string, ...points: Point[]) => {
      c.beginPath();
      for (const q of points) c.lineTo(q.x, q.y);
      c.closePath();
      c.fillStyle = color;
      c.fill();
    };
    c.save();
    face('#07101f77', p(-.2,-.55,0), p(.42,-.55,0), p(.42,.57,0), p(-.2,.57,0));
    // Two shoes grip the steel rails, with a bumper against each wheel.
    for (const y of [-.32, .32]) {
      const a = y - .1, b = y + .1;
      face(black, p(-.18,a,.04), p(.42,a,.04), p(.42,b,.04), p(-.18,b,.04));
      face(steel, p(-.18,a,.05), p(.39,a,.05), p(.39,b,.05), p(-.18,b,.05));
      face(black, p(.08,a,.2), p(.4,a,.12), p(.4,b,.12), p(.08,b,.2));
      line(p(-.16,y,.06), p(-.12,y,.06), '#a3aeb4', 4, c);
    }
    const l = -.52, r = .52;
    face(steel, p(.1,l,.24), p(.1,r,.24), p(.1,r,.045), p(.1,l,.045));
    face('#965023', p(-.1,r,.24), p(.1,r,.24), p(.1,r,.045), p(-.1,r,.045));
    face(yellow, p(-.1,l,.24), p(.1,l,.24), p(.1,r,.24), p(-.1,r,.24));
    for (let i = 0; i < 4; i++) {
      const y = -.49 + .24 * i;
      face(black, p(-.1,y,.24), p(.1,y+.1,.24), p(.1,y+.21,.24), p(-.1,y+.11,.24));
    }
    line(p(-.1,l,.24), p(-.1,r,.24), edge, 2, c);
    line(p(.1,l,.18), p(.1,r,.18), black, 6, c);
    line(p(-.065,r,.15), p(.065,r,.15), black, 10, c);
    line(p(-.045,r,.15), p(.045,r,.15), output.standby ? '#cc5032' : '#ff6242', 5, c);
    c.restore();
  }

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
    function draw(p: Point, z: number, size: number, receiving = false) {
      if (receiving) {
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
          cartBackstop(ctx);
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
      output.c.drawImage(canvas, a.x - w * 0.5 * s, a.y - pivot * s, w * s, h * s);
    }
    return { draw, contains };
  }
  function inFrontOfRail(p: Point) {
    const { w, h, x, y, s } = camera;
    const u = Math.floor((p.x - w / 2 - x) / s + centerU),
      v = Math.floor((p.y - h / 2 - y) / s + camera.pivotV);
    const center = world(pt(0, 5.5));
    const dz = center.depth - (32 + roomDepth[v * roomWidth + u] / 16),
      dv = v - center.v;
    return (
      dv / 384 - (u - center.u) / 192 + Math.sqrt(3 / 8) * dz > 0 &&
      0.5 * dz - (Math.sqrt(3 / 8) * dv) / 96 > 0.04
    );
  }
  async function loadArt(fallback: boolean, signal: AbortSignal) {
    await Promise.all(
      Object.entries(images).map(async ([file, src]) => {
        if (/\/(ren|guard)\d+\.webp$/.test(file) !== fallback) return;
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
    await loadArt(false, signal);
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
      const image = art[name];
      const { width, height } = image;
      const tmp = document.createElement('canvas');
      tmp.width = width;
      tmp.height = height;
      const d = tmp.getContext('2d', { willReadFrequently: true })!;
      d.drawImage(image, 0, 0);
      const bytes = d.getImageData(0, 0, width, height).data;
      const pixels = new Uint8ClampedArray(width * height);
      for (let i = 0; i < pixels.length; i++) pixels[i] = bytes[4 * i];
      tmp.width = 0;
      delete art[name];
      return { u, v, width, height, pixels };
    };
    const room = readDepth('depth');
    const pivot = project(duct.pivot);
    const vent = readDepth('ventilationDepth',
      pivot.u - roomArt.ventilation.width/2, pivot.v - roomArt.ventilation.height/2);
    const mask = room.pixels;
    roomDepth = mask;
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
    const live = await makeFigures(actorDepth, vent, receiving, signal).catch((e) => {
      signal.throwIfAborted();
      console.warn(e);
      return undefined;
    });
    if (live) actors = live;
    else {
      const [{ makeCast }] = await Promise.all([import('../cast'), loadArt(true, signal)]);
      actors = makeCast(art, actorDepth, vent, receiving);
      spriteActors = true;
    }
    signal.throwIfAborted();
    resize();
  }

  return {
    preload, inFrontOfRail, art, props, get roomDepth() { return roomDepth; },
    get actors() { return actors; }, get spriteActors() { return spriteActors; }, roomArt, dimmed,
    get cabinetMask() { return cabinetMask; }, fanMount, get fanMask() { return fanMask; },
    steamMount, get steamMask() { return steamMask; }, get bayDepth() { return bayDepth; },
    get cutaway() { return cutaway; },
  };
}
