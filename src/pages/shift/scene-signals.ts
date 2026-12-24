import {
  diagnosticLabel, guardSignal, diagnosticDuration, gripTime, receivingDoor, seconds, dist, pt,
  type Game, type ResponseTarget, type Point,
} from '../../entities/shift';
import { receivingSign } from './receiving-sign';
import type { FrameOptions } from './render/frame-options';
import type { RoomCamera } from './camera';

interface SignalPainter {
  c: CanvasRenderingContext2D;
  camera: Pick<RoomCamera, 'frame' | 's' | 'contains'>;
  mint: string;
  red: string;
  amber: string;
  screen(p: Point, z?: number): Point;
  responseAnchor(g: Game, target: ResponseTarget): Point;
  line(a: Point, b: Point, color: string, width?: number): void;
  dot(p: Point, radius: number, color: string): void;
  ring(p: Point, radius: number, color: string, width?: number): void;
  label(p: Point, text: string, color: string): Point & { half: number };
  between(a: Point, b: Point, t: number): Point;
  ease(t: number): number;
}

export function createSceneSignals({
  c, camera, mint, red, amber, screen, responseAnchor, line, dot, ring, label, between, ease,
}: SignalPainter) {
  function objectResponse(g: Game, feedback: boolean, markers: Point[], timer?: ReturnType<typeof label>) {
    const event = g.events.response;
    if (!event || event.inside !== g.door10.inside || g.chase.local?.grip) return;
    if (event.state === 'denied' && (
      (event.target === '09' && g.vault.canOperateVault) ||
      (event.target === '10' && !g.transfer.needsPass && !g.cargo.carried)
    )) return;
    if (event.target === 'radio' && g.props.radioAt && event.state === 'accepted') return;
    const age = seconds(g.time - event.time);
    if (age >= 1.8) return;
    const a = responseAnchor(g, event.target);
    if (!camera.contains(a)) return;
    const ok = event.state === 'accepted';
    const color = ok ? mint : red;
    const pulse = ease(age / .55);
    c.save();
    c.globalAlpha *= ease((1.8 - age) / .32);
    c.lineCap = c.lineJoin = 'round';
    if (pulse < 1) {
      c.save();
      c.globalAlpha *= 1 - pulse;
      c.beginPath();
      c.arc(a.x, a.y, 10 + 16 * pulse, 0, 2 * Math.PI);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }

    // Pick a short leader that keeps the actor, alert marks and timer readable.
    const text = feedback && !g.chase.local ? event.caption : '';
    c.font = '600 12px system-ui';
    const half = text ? c.measureText(text).width / 2 + 19 : 11;
    const f = camera.frame;
    const ren = screen(g.player.pos, 1.25);
    const options = [
      pt(0, -39), pt(-half - 18, -20), pt(half + 18, -20), pt(0, 40),
      pt(half + 48, 24), pt(-half - 48, 24), pt(0, -80),
    ];
    if (event.target === '10' && !g.door10.inside) options.unshift(pt(0, 32));
    const choices = options.map(d => pt(
      Math.max(f.x + half + 3, Math.min(f.x + f.width - half - 3, a.x + d.x)),
      Math.max(f.y + 14, Math.min(f.y + f.height - 14, a.y + d.y))));
    const fits = (p: Point) => Math.abs(p.x - a.x) > half + 9 || Math.abs(p.y - a.y) > 24;
    const sign = g.receiving && !g.door10.inside ? receivingSign(screen, camera.s) : undefined;
    const clear = (p: Point) => fits(p) &&
      (!sign || Math.abs(p.x - sign.x) > half + sign.half || Math.abs(p.y - sign.y) > 13 + sign.extent) &&
      (Math.abs(p.x - ren.x) > half + 10 || Math.abs(p.y - ren.y) > Math.max(42, camera.s * 137 + 12)) &&
      (!timer || Math.abs(timer.x - p.x) > half + timer.half + 4 || Math.abs(timer.y - p.y) > 27) &&
      markers.every(m => Math.abs(p.x - m.x) > half + 16 || Math.abs(p.y - m.y) > 28);
    const b = choices.find(clear) ?? choices.find(fits) ?? choices[0];
    line(a, b, color, 1.25);
    c.translate(b.x, b.y);
    c.beginPath();
    c.roundRect(-half, -11, 2 * half, 22, text ? 7 : 11);
    c.fillStyle = '#071621f7';
    c.fill();
    c.strokeStyle = color;
    c.stroke();
    if (text) {
      c.fillStyle = '#f1faff';
      c.textAlign = 'center';
      c.fillText(text, 7, 4);
      c.translate(12 - half, 0);
    }
    if (ok) {
      line(pt(-5, 0), pt(-2, 3), color, 2);
      line(pt(-2, 3), pt(5, -4), color, 2);
    } else if (event.state === 'blocked') {
      line(pt(-5, 0), pt(5, 0), color, 3);
    } else {
      line(pt(-4, -4), pt(4, 4), color, 2);
      line(pt(-4, 4), pt(4, -4), color, 2);
    }
    c.restore();
  }

  // Draw after room occlusion, in CSS pixels. These annotations never enter the
  // fixture hit map. A clipped signal points back towards its source on zoom.
  function sceneSignals(g: Game, showAdvice: boolean, feedback: boolean, arc?: FrameOptions['arc']) {
    if (!g.started || g.lift.departing) return;
    const f = camera.frame;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const markers: Point[] = [];
    c.save();
    for (const npc of g.guards) {
      if (npc.inside !== g.door10.inside) continue;
      const state = guardSignal(g, npc);
      if (!state) continue;
      const head = screen(npc.pos, 2.12);
      const anchor = pt(head.x, head.y - 17);
      if (!camera.contains(anchor) && !npc.pursuit && !npc.suspicion) continue;
      const b = pt(clamp(anchor.x, f.x + 17, f.x + f.width - 17),
        clamp(anchor.y, f.y + 17, f.y + f.height - 17));
      const overlap = markers.find(other => dist(other, b) < 31);
      if (overlap) b.x = overlap.x + (overlap.x < f.x + f.width / 2 ? 32 : -32);
      markers.push(b);
      const search = state === 'search' || state === 'cover';
      const urgent = state === 'chase' || state === 'grip';
      const color = urgent ? '#ff6255' : search ? '#ff9e43' : '#ffe062';
      c.save();
      if (dist(anchor, b) > 2) {
        const d = dist(head, b);
        line(b, between(b, head, Math.min(1, 21 / d)), color, 2);
      }
      const progress = state === 'grip' ? npc.pursuit!.grip / gripTime :
        state === 'suspicion' ? npc.suspicion : 1;
      dot(b, 14, '#07131ff5');
      if (urgent) dot(b, 10, color);
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(b.x, b.y, 12, 0, Math.PI * 2);
      c.strokeStyle = '#39404a';
      c.stroke();
      if (search) c.setLineDash([4.7, 4.7]);
      c.beginPath();
      c.arc(b.x, b.y, 12, -Math.PI / 2, Math.PI * (2 * Math.min(1, progress) - .5));
      c.strokeStyle = color;
      c.stroke();
      if (state === 'radio' || state === 'cover') {
        dot(b, 2, color);
        c.setLineDash([]);
        c.lineWidth = 1.6;
        for (const side of [0, Math.PI]) {
          for (const radius of [5, 8]) {
            c.beginPath();
            c.arc(b.x, b.y, radius, side - .8, side + .8);
            c.stroke();
          }
        }
      } else {
        c.font = '900 17px system-ui';
        c.textAlign = 'center';
        c.fillStyle = urgent ? '#220f12' : color;
        c.fillText(urgent ? '!' : '?', b.x, b.y + 6);
      }
      if (state === 'grip') {
        const feet = screen(g.player.pos);
        ring(feet, 24, '#230f14', 5);
        ring(feet, 24, color, 2.5);
        if (showAdvice && camera.contains(feet)) label(pt(feet.x, feet.y + 32), 'Вырвись!', color);
      }
      c.restore();
    }

    let timerBox: ReturnType<typeof label> | undefined;
    const timer = diagnosticLabel(g);
    if (timer) {
      const source = g.door10.inside ? screen(receivingDoor.room, 1.5) : screen(pt(4.52, .23), 1.19);
      const x = clamp(source.x, f.x + 55, f.x + f.width - 55);
      let y = clamp(source.y - 42, f.y + 17, f.y + f.height - 17);
      if (markers.some(p => Math.abs(p.x - x) < 70 && Math.abs(p.y - y) < 31))
        y = y > f.y + 52 ? y - 34 : y + 34;
      const color = g.security.diagnosticSeconds <= 3 ? amber : mint;
      const point = pt(x, y);
      line(point, between(point, source, Math.min(1, 48 / dist(point, source))), color);
      if (camera.contains(source)) dot(source, 3, color);
      const box = label(point, timer, color);
      timerBox = box;
      const left = box.x - box.half + 6;
      line(pt(left, box.y + 10), pt(left + (2 * box.half - 12) * g.security.diagnosticLeft / diagnosticDuration, box.y + 10), color, 2);
    }
    c.restore();
    const requested = g.door10.crossingRequested ? '10' : g.player.queued?.id === 'door' ? '09' :
      g.bay.cabinet.collecting ? 'cabinet' : g.bay.order;
    if (requested && !g.chase.local) {
      const target = responseAnchor(g, requested);
      const radius = 13 + 2 * Math.sin(g.time * 8);
      c.save();
      c.strokeStyle = '#baf7ff';
      c.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const start = Math.PI * (.5 * i + .15);
        c.beginPath();
        c.arc(target.x, target.y, radius, start, start + .65);
        c.stroke();
      }
      c.restore();
    }
    objectResponse(g, feedback, markers, timerBox);
    if (g.watch && (!g.door10.inside || g.chase.local || g.time < g.radio.reportUntil)) dialogue(g, timerBox, arc);
  }

  function dialogue(g: Game, timer?: ReturnType<typeof label>, arc?: FrameOptions['arc']) {
    const chase = g.chase.local;
    if (chase?.grip) return;
    const caller = g.radio.reportBy ? g.watch! : g.patrolGuard;
    const line = g.time < g.radio.reportUntil && caller.inside === g.door10.inside
      ? { second: g.radio.reportBy, text: g.radio.radioSender !== undefined ? 'К десятой!' : 'На помощь!' }
      : chase?.reaction && !chase.lost && !chase.backup
      ? { second: chase !== g.patrolGuard.pursuit, text: 'Стоять!' }
      : g.security.reportingMissingPass && !g.door10.inside ? { second: false, text: 'Где мой пропуск?! Тревога!' }
      : chase ? undefined : g.watch!.speech(g.time);
    if (!line || g.locked || g.lift.ascending || ('cue' in line && line.cue && g.theft.pending)) return;
    const opening = 'cue' in line && !!line.cue;
    const a = screen(line.second ? g.watch!.pos : g.patrolGuard.pos, opening ? 2.28 : 2.85);
    const x = Math.max(camera.frame.x + 12, Math.min(camera.frame.x + camera.frame.width - 12, a.x));
    const theft = g.watch!.canSteal(g) || g.theft.canPrepareTheft;
    const height = opening ? 44 : 29;
    const tail = opening && !line.second ? 19 : 7;
    const top = camera.frame.y + height + tail + 6;
    const offset = chase || g.security.reportingMissingPass ? 34 : theft ? 56 : 0;
    let y = Math.max(top, Math.min(camera.frame.y + camera.frame.height - 8, a.y - offset));
    c.save();
    c.font = '600 13px system-ui';
    const rows = line.text.split('\n');
    const w = Math.max(...rows.map(row => c.measureText(row).width)) + 22;
    const frame = camera.frame;
    const leftEdge = frame.x + 7, rightEdge = frame.x + frame.width - w - 7;
    let left = Math.max(leftEdge, Math.min(rightEdge, x - w / 2));
    if (opening) {
      // Keep the tip by the speaker. Slide the bubble along the wall instead of
      // lifting it over the sign or moving it to the far side of the action arc.
      const sign = receivingSign(screen, camera.s);
      left = Math.max(leftEdge, Math.min(left, sign.x - sign.half - w - 5, x - w * (line.second ? .5 : .82)));
      if (arc && Math.abs(left + w / 2 - arc.x) < w / 2 + 116 &&
          y > arc.y - 6 && y - height - tail < arc.y + 122) {
        c.restore();
        return;
      }
    } else if (g.receiving && !g.door10.inside && !arc) {
      const sign = receivingSign(screen, camera.s);
      if (left + w > sign.x - sign.half && Math.abs(y - 21 - sign.y) < 18 + sign.extent)
        y = Math.max(top, sign.y - sign.extent);
    }
    // Leave the terminal readable when a call and a countdown coincide.
    if (timer && Math.abs(y - 21 - timer.y) < 33 && Math.abs(left + w / 2 - timer.x) < w / 2 + timer.half + 6) {
      const side = timer.x > x ? timer.x - timer.half - w - 7 : timer.x + timer.half + 7;
      if (side >= leftEdge && side <= rightEdge && x >= side && x <= side + w) left = side;
      else y = timer.y - 15 >= top ? timer.y - 15 : timer.y + 55;
    }
    // Keep dialogue outside both the action buttons and the diamond at the tap.
    if (!opening && arc && Math.abs(left + w / 2 - arc.x) < w / 2 + 116) {
      const above = arc.y - (arc.below ? 36 : 6);
      const below = arc.y + (arc.below ? 158 : 188);
      if (y > above && y < below) y = above >= top ? above : below;
    }
    // A low speech bubble can cover the destination when the arc sits near the header.
    if (arc?.steps?.length) {
      const route = [g.player.pos, ...arc.steps].map(q => screen(q));
      if (route.some(q => Math.abs(q.x - left - w / 2) < w / 2 + 14 && Math.abs(q.y - y + 21) < 30)) {
        const clearY = Math.max(...route.map(q => q.y), arc.y + (arc.below ? 116 : 134)) + 53;
        if (!opening && clearY <= frame.y + frame.height - 4) y = clearY;
        else if (!chase && !g.security.reportingMissingPass && g.time >= g.radio.reportUntil) {
          // On short screens only idle chatter can yield to the walk preview.
          c.restore();
          return;
        }
      }
    }
    const tip = Math.max(left + 10, Math.min(left + w - 10, x));
    c.fillStyle = '#081827f5';
    c.strokeStyle = line.second ? '#60deea' : '#f69a72';
    c.lineWidth = 1.25;
    c.beginPath();
    c.roundRect(left, y - height - tail, w, height, 9);
    c.fill();
    c.stroke();
    c.fillStyle = c.strokeStyle;
    c.beginPath();
    c.moveTo(tip - 5, y - tail);
    c.lineTo(tip + 5, y - tail);
    c.lineTo(x, y);
    c.fill();
    c.fillStyle = '#fff';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    rows.forEach((row, i) => c.fillText(row, left + 11, y - tail - height / 2 + (i - (rows.length - 1) / 2) * 16));
    c.restore();
  }

  return sceneSignals;
}
