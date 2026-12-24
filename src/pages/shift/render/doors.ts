import { readerState, portal, receivingOrigin, Game, pt, type Point } from '../../../entities/shift';
import { readerRadius, readerSlope } from '../vaultTap';
import { edgePhase } from '../workshop';
import { doorOpacity, opening } from '../occlusion';
import type { SurfaceLayer } from './surface';
import type { WorkshopLayer } from './workshop';
import type { PaintLayer } from './paint';
import type { AssetsLayer } from './assets';
import type { GeometryLayer } from './geometry';

export type DoorsLayer = ReturnType<typeof createDoorsLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  workshopLayer: WorkshopLayer;
  paintLayer: PaintLayer;
  assets: AssetsLayer;
  geometryLayer: GeometryLayer;
};

export function createDoorsLayer(inputs: Inputs) {
  const { amber, red, mint, camera, screen, ease, output } = inputs.surfaceLayer;
  const { motion } = inputs.workshopLayer;
  const { dot, line } = inputs.paintLayer;
  const { art } = inputs.assets;
  const { doorSill, receivingReader } = inputs.geometryLayer;

  // The coloured strip identifies the card, the symbol describes access.
  // An open leaf at 10 never grants clearance by itself.
  function accessLight(g: Game, id: '09' | '10', p: Point) {
    const state = readerState(g, id);
    const key = id === '09' ? amber : '#65e2ff';
    const color = state === 'blocked' ? red : state === 'locked' ? key :
      state === 'watched' || state === 'scanning' ? amber : mint;
    const r = readerRadius(camera.s);
    output.c.save();
    output.c.transform(1, readerSlope, 0, 1, p.x, p.y);
    output.c.scale(r / 8, r / 8);
    output.c.fillStyle = '#06141f';
    output.c.strokeStyle = key + '99';
    output.c.lineWidth = 1;
    output.c.beginPath();
    output.c.roundRect(-8, -9, 16, 18, 4);
    output.c.fill();
    output.c.stroke();
    output.c.lineCap = output.c.lineJoin = 'round';

    // Follow the face's own rounded corners. Keep the pass colour visible
    // through the gaps between the two animated halves of the rim.
    const pulse = edgePhase(motion.displayTime + (id === '09' ? 1.125 : 2.25),
      id === '09' ? motion.cue('door') : 0);
    const gap = 3.8 - pulse * 2.6;
    output.c.beginPath();
    for (const side of [-1, 1]) {
      output.c.moveTo(side * gap, -9);
      output.c.arcTo(side * 8, -9, side * 8, -5, 4);
      output.c.arcTo(side * 8, 9, side * 4, 9, 4);
      output.c.lineTo(side * gap, 9);
    }
    output.c.strokeStyle = color + '42';
    output.c.lineWidth = 3 + pulse;
    output.c.stroke();
    output.c.strokeStyle = color;
    output.c.lineWidth = 1.15 + .45 * pulse;
    output.c.stroke();
    output.c.lineWidth = .55;
    output.c.strokeStyle = '#e5fff9';
    output.c.save();
    output.c.globalAlpha *= .28 + .65 * pulse;
    output.c.stroke();
    output.c.restore();

    output.c.lineWidth = 1.7;
    output.c.strokeStyle = output.c.fillStyle = color;
    output.c.beginPath();
    if (state === 'watched') {
      output.c.moveTo(-6, 0);
      output.c.quadraticCurveTo(0, -8, 6, 0);
      output.c.quadraticCurveTo(0, 8, -6, 0);
      output.c.stroke();
      dot(pt(0, 0), 2, color);
    } else if (state === 'blocked') {
      output.c.arc(0, 0, 5.3, 0, 2 * Math.PI);
      output.c.moveTo(-3, 0);
      output.c.lineTo(3, 0);
      output.c.stroke();
    } else if (state === 'locked') {
      output.c.arc(0, -1.5, 3, Math.PI, 2 * Math.PI);
      output.c.stroke();
      output.c.fillRect(-4.5, -1.5, 9, 6.5);
      dot(pt(0, 1.5), 1.2, '#06141f');
    } else if (state === 'open') {
      output.c.moveTo(-2, -4);
      output.c.lineTo(-6, 0);
      output.c.lineTo(-2, 4);
      output.c.moveTo(2, -4);
      output.c.lineTo(6, 0);
      output.c.lineTo(2, 4);
      output.c.stroke();
    } else if (state === 'scanning') {
      output.c.strokeRect(-5, -4, 10, 8);
      const y = 4 * Math.sin(g.time * 10);
      line(pt(-6, y), pt(6, y), mint, 2);
    } else {
      output.c.moveTo(-4.5, 0);
      output.c.lineTo(-1.5, 3);
      output.c.lineTo(4.5, -3);
      output.c.stroke();
    }
    output.c.restore();
  }

  // The back wall is baked into the warehouse. Clip the replacement passage
  // and the sliding leaf to the same opening, excluding the fixed jambs.
  function inOpening(a: Point, paint: () => void) {
    output.c.save();
    output.c.translate(a.x, a.y);
    output.c.scale(camera.s, camera.s);
    output.c.transform(1, 0.5, 0, 1, 0, 0);
    output.c.beginPath();
    output.c.rect(opening.left, opening.top, opening.width, opening.height);
    output.c.clip();
    output.c.transform(1, -0.5, 0, 1, 0, 0);
    paint();
    output.c.restore();
  }

  // Composite this into the hall before the actors. The room transition fades
  // it with the wall, leaving the real floor visible from the receiving side.
  function drawPassage() {
    const a = screen(portal, 1.2);
    const passage = art.receivingPassage;
    inOpening(a, () => {
      const x = -passage.width / 2, y = -passage.height / 2;
      output.c.fillStyle = '#061221';
      output.c.fillRect(x, y, passage.width, passage.height);
      output.c.drawImage(passage, x, y);
    });
  }

  // From the warehouse the near return of the wall is in front of the
  // corridor. Cut back just this face as the sight line crosses the jamb.
  function cutDoorWall(amount: number) {
    if (!amount) return;
    const a = screen(portal, 1.2);
    output.c.save();
    output.c.translate(a.x, a.y);
    output.c.scale(camera.s, camera.s);
    output.c.translate(opening.left + opening.width + 62, -18);
    output.c.scale(1, 1.65);
    output.c.globalCompositeOperation = 'destination-out';
    output.c.globalAlpha = amount;
    const fade = output.c.createRadialGradient(0, 0, 79, 0, 0, 152);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, '#0000');
    output.c.fillStyle = fade;
    output.c.fillRect(-152, -152, 304, 304);
    output.c.restore();
  }

  function drawReceivingDoor(g: Game) {
    const sill = doorSill(g);
    const a = screen(sill, 1.2);
    const opacity = g.door10.progress < 1 ? 1 : doorOpacity(g.door10.doorwayPosition, sill, g.player.quiet);
    if (!g.watch) {
      accessLight(g, '10', receivingReader(g));
      return;
    }
    const { receivingFrame: frame, receivingLeaf: leaf } = art;
    const s = camera.s;
    const slide = 110 * ease(g.watch.aperture(g.time));
    output.c.save();
    output.c.globalAlpha = opacity;
    inOpening(a, () => {
      output.c.drawImage(leaf, -leaf.width / 2 - slide, -leaf.height / 2 - slide / 2);
    });
    output.c.drawImage(frame, a.x - frame.width * s / 2, a.y - frame.height * s / 2, frame.width * s, frame.height * s);
    output.c.restore();
    accessLight(g, '10', receivingReader(g));
  }

  // Both curb passes use the same local floor pivot. During the return pan
  // the receiving floor is still visible in warehouse coordinates.
  function drawCurb(room: 'hall' | 'receiving', g: Game, alpha = 1) {
    const img = room === 'hall' ? art.receivingHallCurb : art.receivingWall;
    const offset = room === 'receiving' && !g.door10.inside && !g.ventilation.changingFloor ? receivingOrigin : pt(0, 0);
    const a = screen(pt(3.5 + offset.x, 3.5 + offset.y));
    const w = img.width * camera.s,
      h = img.height * camera.s;
    output.c.save();
    output.c.globalAlpha = alpha;
    output.c.drawImage(img, a.x - w / 2, a.y - h / 2, w, h);
    output.c.restore();
  }

  return { drawCurb, drawReceivingDoor, cutDoorWall, drawPassage, accessLight };
}
