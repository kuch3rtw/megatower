import { fixtures, type Interactive, type Hint, Game, pt, type Item, type Point } from '../../../entities/shift';
import { roomWidth } from '../projection';
import type { SurfaceLayer } from './surface';
import type { PaintLayer } from './paint';
import type { WorkshopLayer } from './workshop';
import type { AssetsLayer } from './assets';
import type { GeometryLayer } from './geometry';
import type { CargoLayer } from './cargo';

export type FixturesLayer = ReturnType<typeof createFixturesLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  paintLayer: PaintLayer;
  workshopLayer: WorkshopLayer;
  assets: AssetsLayer;
  geometryLayer: GeometryLayer;
  cargoLayer: CargoLayer;
};

export function createFixturesLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { camera, between, mint, screen, world, output } = inputs.surfaceLayer;
  const { glow, line } = inputs.paintLayer;
  const { activeEdges, motion, lockerPoint, breakerGrip } = inputs.workshopLayer;
  const { strips } = inputs.geometryLayer;
  const { clipTunnel } = inputs.cargoLayer;

  // Practical lights follow the meshes in scene.py. The warm lights move
  // with the objective. Cool light picks out a handle or threshold in reach.
  function lamp(a: Point, b: Point, light: NonNullable<ReturnType<Interactive['light']>>, width = 5, spread = 58) {
    const { tint, alpha, core } = light;
    const s = camera.s;
    output.c.save();
    output.c.lineCap = 'round';
    output.c.globalCompositeOperation = 'lighter';
    output.c.globalAlpha *= alpha;
    glow(between(a, b, .5), spread * s, tint + 'ae');
    line(a, b, tint + '55', Math.max(3, 2.7 * width * s));
    line(a, b, tint, Math.max(1.6, width * s));
    line(a, b, core, Math.max(.7, width * s * .4));
    output.c.restore();
  }

  function gripEdges(id: 'door' | 'rail' | 'case' | 'cabinet', point: Point,
    slope: number, width: number, height: number, tint = mint) {
    const s = camera.s;
    output.c.save();
    output.c.transform(s, slope * s, 0, s, point.x, point.y);
    activeEdges(id, width, height, tint);
    output.c.restore();
  }

  function caseEdges(p: Point, base: number, size: number) {
    gripEdges('case', screen(pt(p.x, p.y + .335 * size), base + .27 * size), .5,
      29 * size, 14 * size);
  }

  function fixture(
    g: Game,
    id: Item,
    selected: Item | undefined,
    hint: Hint | undefined,
    aim: string,
    p = g.targets.at(id),
    lever = 0,
  ) {
    const target = aim === 'magnet' && g.equipment.magnetic(id) || hint === id ? id : selected;
    const light = fixtures[id].light(g, motion.cue(id), target, !!hint, p);
    if (!light) return;
    // The travelling handle must not shine through the stack by the lift.
    if (id === 'cart' || (id === 'case' && g.cargo.parcel.kind === 'floor')) {
      const { u, v, depth } = world(p, id === 'cart' ? 1.66 : 0.2);
      if (32 + assets.roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 < depth - 0.65) return;
    }
    const s = camera.s;
    output.c.save();
    const strip = (a: Point, b: Point, width = 5, spread = 58) => {
      strips.push({ id, a, b });
      lamp(a, b, light, width, spread);
    };
    const at = (x: number, y: number, z: number) => screen(pt(x, y), z);
    switch (id) {
      case 'case': {
        const home = g.cargo.parcel.kind === 'home';
        const size = home ? 1 : 0.69,
          base = home ? 0.99 : 0;
        const front = (x: number, z: number) => at(p.x + x * size, p.y + 0.335 * size, base + z * size);
        strip(front(-0.22, 0.27), front(0.22, 0.27), 6, 88);
        strip(front(0.41, 0.27), at(p.x + 0.44 * size, p.y - 0.26 * size, base + 0.27 * size), 2, 42);
        break;
      }
      case 'lift':
        for (const [x, y] of [
          [5.61, 8.44],
          [8.44, 5.61],
        ])
          lamp(at(x - 0.06, y, 1.6 + g.lift.platformHeight), at(x + 0.06, y, 1.6 + g.lift.platformHeight), light, 10, 85);
        break;
      case 'door':
        if (!g.vault.open) strip(at(1.74, 2.665, 2.208), at(2.26, 2.665, 2.208), 7, 78);
        for (const x of [1.45, 2.55]) strip(at(x, 2.69, 0.2), at(x, 2.69, 2.52), 3.7, 53);
        break;
      case 'cart':
        strip(at(p.x + 0.57, p.y - 0.37, 1.66), at(p.x + 0.57, p.y + 0.37, 1.66));
        strip(at(p.x - 0.55, p.y - 0.37, 1.66), at(p.x - 0.55, p.y + 0.37, 1.66));
        break;
      case 'locker':
        if (!g.player.hidden && motion.angle < 0.7) {
          strip(lockerPoint(0.23, 0.98, motion.angle, 0.06), lockerPoint(0.23, 1.33, motion.angle, 0.06), 7, 85);
          // Ren can stand directly in front of the latch. Spill light through
          // the top louvre so the locker still reads at arm's length.
          strip(lockerPoint(0.21, 2.1), lockerPoint(0.67, 2.1), 3, 54);
        }
        break;
      case 'radio':
        if (g.props.radioAt || g.time - g.props.rangAt < 2.1) break;
        output.c.globalAlpha *= 0.55;
        strip(at(0.4, 5.68, 1.51), at(0.4, 6.32, 1.51), 5, 65);
        break;
      case 'light': {
        output.c.globalAlpha *= 0.78;
        const { base, tip } = breakerGrip(lever);
        strip(base, tip, 9, 81);
        break;
      }
      case 'computer':
        strip(at(4.28, .23, 1.19), at(4.76, .23, 1.19), 5, 65);
        break;
      case 'rail':
        if (g.door10.inside) strip(at(p.x-.24, p.y, .99), at(p.x+.24, p.y, .99), 7, 74);
        else strip(at(p.x, p.y-.24, 1.05), at(p.x, p.y+.24, 1.05), 7, 74);
        break;
      case 'tunnel':
        clipTunnel();
        strip(at(p.x - 0.28, p.y + 0.56, 1.04), at(p.x + 0.28, p.y + 0.56, 1.04), 6, 86);
        output.c.globalAlpha *= light.alpha;
        glow(at(p.x, p.y + 0.55, 0.25), 76 * s, light.tint + '84');
        break;
    }
    output.c.restore();
  }

  return { gripEdges, lamp, caseEdges, fixture };
}
