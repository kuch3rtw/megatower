import { diagnosticDuration, warehouse, sensorRadius, fixed, Game, seconds, pt, type Point } from '../../../entities/shift';
import { roomWidth } from '../projection';
import type { SurfaceLayer } from './surface';
import type { AssetsLayer } from './assets';
import type { PaintLayer } from './paint';

export type SensorsLayer = ReturnType<typeof createSensorsLayer>;

export function createSensorsLayer(surfaceLayer: SurfaceLayer, assets: AssetsLayer, paintLayer: PaintLayer) {
  const { world, between, camera, ease, amber, screen, output } = surfaceLayer;
  const { line, glow, dot } = paintLayer;

  // Clip the beams once against the depth pass. The tall bulkhead, fan
  // and duct can each hide part of a line, even at the overview scale.
  const { lower, upper } = warehouse.sensors;
  const emitters = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => pt(fixed.case.x + x * sensorRadius, fixed.case.y + y * sensorRadius));
  type Beam = { start: Point; end: Point; side: number; height: number };
  const beams: Beam[] = [];
  const heads: { p: Point; height: number }[] = [];
  function exposed(p: Point, z: number) {
    const { u, v, depth } = world(p, z);
    return 32 + assets.roomDepth[Math.round(v) * roomWidth + Math.round(u)] / 16 >= depth - 0.15;
  }
  function prepareSensors() {
    beams.length = 0;
    heads.length = 0;
    for (const height of [lower, upper]) {
      emitters.forEach((start, i) => {
        if (exposed(start, height)) heads.push({ p: start, height });
        const end = emitters[(i + 1) % emitters.length];
        let begin: Point | undefined;
        for (let n = 0; n <= 128; n++) {
          const p = between(start, end, n / 128);
          const visible = exposed(p, height);
          if (visible) begin ??= p;
          if (begin && (!visible || n === 128)) {
            beams.push({ start: begin, end: p, side: i, height });
            begin = undefined;
          }
        }
      });
    }
  }
  // The same red pulse appears on the remote cut-off.
  function sensorLoop(g: Game, clock: number) {
    const s = camera.s;
    const time = g.started ? g.lift.animationTime : clock / 1000;
    const power = g.security.alarm || g.security.sensorsArmed;
    const remaining = g.security.diagnosticSeconds;
    const ending = remaining > 0 && remaining <= 3;
    const pulse = 0.5 + 0.5 * Math.sin(time * (g.security.alarm || ending ? 9 : 3.3));
    const testing = !power && g.reader.cardCheck === 1;
    const switched = !g.props.power && g.events.effect?.item === 'light' ? g.time - g.events.effect.t : Infinity;
    const backup = g.security.sensorsArmed ? ease((switched - 0.25) / 0.2) * (1 - ease((switched - 0.55) / 0.7)) : 0;
    const color = ending ? amber : power ? '#ff433a' : '#76ffe1';
    output.c.save();
    output.c.lineCap = 'round';
    if (power) {
      for (const { start, end, height } of beams) {
        const a = screen(start, height), b = screen(end, height);
        const main = height === upper;
        const width = Math.max(1.5, 6 * s) * (main ? 1 : .65);
        line(a, b, main ? '#ff001f40' : '#ff001f29', width * (3.4 + backup * 2));
        line(a, b, main ? '#ff1535' : '#ff263adc', width);
        if (main) {
          line(a, b, '#ffb9ac', width * .4);
          const spot = between(a, b, (((time * 0.55) % 1) + 1) % 1);
          glow(spot, 30 * s, '#ff412084');
        }
      }
    }
    // The cut-off is immediate. A short afterglow retracts in sequence.
    const elapsed = seconds(diagnosticDuration - g.security.diagnosticLeft);
    if (remaining && elapsed < 0.52) {
      for (const { start, end, side, height } of beams) {
        const t = ease((elapsed - side * 0.09) / 0.25);
        if (t >= 1) continue;
        const a = screen(start, height);
        const b = between(screen(end, height), a, t);
        line(a, b, '#76ffe1aa', Math.max(1, 4 * s));
        glow(b, 56 * s, '#76ffe1ba');
      }
    }
    for (const { p, height } of heads) {
      const a = screen(p, height);
      if (height === lower) {
        dot(a, Math.max(1, 5 * s), color);
        continue;
      }
      glow(a, (testing ? 84 : 34 + (remaining ? 54 : 20) * pulse + 50 * backup) * s, color + 'ad');
      dot(a, Math.max(2.1, (testing ? 13 : remaining ? 10 : 9) * s), color);
      dot(a, Math.max(0.67, 3 * s), '#fff3c8');
    }
    if (g.security.alarm) {
      output.c.globalAlpha = 0.35 + 0.55 * pulse;
      for (const p of [screen(fixed.door, 2.69), screen(fixed.case, 1.34), screen(fixed.lift, 0.1)])
        glow(p, 340 * s, '#ff230096');
    }
    output.c.restore();
  }

  return { prepareSensors, sensorLoop };
}
